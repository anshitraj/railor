import type { PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { planned, type Ticket } from "./collection-plan";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";

// Reviewed country-specific bank routes only. Do not infer an entire provider's
// coverage from a currency converter or from one successful calculator request.
const routes = new Map([
  ["USD:INR", { origin: "US", destination: "IN", country: "india" }],
  ["GBP:INR", { origin: "GB", destination: "IN", country: "india" }],
  ["EUR:INR", { origin: "DE", destination: "IN", country: "india" }],
  ["CAD:INR", { origin: "CA", destination: "IN", country: "india" }],
  ["USD:EUR", { origin: "US", destination: "DE", country: "germany" }],
  ["USD:MXN", { origin: "US", destination: "MX", country: "mexico" }],
]);

// Additional Wise bank routes reviewed against the country guides. These are
// not Xoom corridors. Amounts remain limited to the scheduled transactions.
const wiseRoutes = new Map([
  ...routes,
  ["USD:CAD", { origin: "US", destination: "CA", country: "canada" }],
  ["USD:GBP", { origin: "US", destination: "GB", country: "uk" }],
  ["GBP:USD", { origin: "GB", destination: "US", country: "usa" }],
  ["GBP:EUR", { origin: "GB", destination: "DE", country: "germany" }],
  ["EUR:GBP", { origin: "DE", destination: "GB", country: "uk" }],
  ["CAD:EUR", { origin: "CA", destination: "DE", country: "germany" }],
]);

const guides: Record<string, string> = {
  INR: "https://wise.com/help/articles/2932151/guide-to-inr-transfers",
  EUR: "https://wise.com/help/articles/2932149/guide-to-eur-transfers",
  MXN: "https://wise.com/help/articles/2932354/guide-to-mxn-transfers",
  GBP: "https://wise.com/help/articles/2932148/guide-to-gbp-transfers",
  USD: "https://wise.com/help/articles/2932150/guide-to-usd-transfers",
  CAD: "https://wise.com/help/articles/2932153/guide-to-cad-transfers",
};

/** Product scope only. Individual customer approval and remaining daily limits are unknown. */
export function wiseSenderProof(ticket: Ticket, row: PriceRow): string | null {
  const key = `${ticket.from}:${ticket.to}`;
  const route = (row.providerSlug === "wise" ? wiseRoutes : routes).get(key);
  if (!route || !planned(ticket) || route.origin !== CURRENCY_HOME_COUNTRY[ticket.from] ||
    route.destination !== CURRENCY_HOME_COUNTRY[ticket.to] || !isCompleteLivePublicQuote(row) ||
    row.side === "recipient" || row.feeCurrency !== ticket.from ||
    (row.senderCountry && row.senderCountry !== route.origin) ||
    (row.requestedProfile && row.requestedProfile !== ticket.profile) ||
    row.publicOffer || row.reportedDiscount || row.feeItems?.some(item => item.amount < 0)) return null;

  const origin = route.origin.toLowerCase();
  const methods = row.observedMethods;
  if (row.providerSlug === "wise") {
    const scope = row.optionScope;
    if (!scope || scope.from !== ticket.from || scope.to !== ticket.to || scope.amount !== ticket.amount ||
      scope.profile !== ticket.profile) return null;
    const euro = key === "USD:EUR";
    if (row.product?.id !== (euro ? "wise:usd-eur-bank" : "wise:send") ||
      row.source.url !== (euro ? "https://wise.com/us/send-money/send-money-to-europe" : "https://wise.com/") ||
      methods?.payIn !== "BANK_TRANSFER" || methods.payOut !== "BANK_TRANSFER" ||
      row.costComplete !== true) return null;
    if (ticket.profile === "business") {
      // The guide limits transfers involving a business to 1.5m INR per working day.
      if (row.requestedProfile !== "business" || row.recipientAmount === null ||
        (ticket.to === "INR" && row.recipientAmount > 1_500_000)) return null;
      return guides[ticket.to] ?? null;
    }
    if (!routes.has(key)) return guides[ticket.to] ?? null;
    return `https://wise.com/${origin}/send-money/send-money-to-${route.country}`;
  }

  if (row.providerSlug !== "xoom" || ticket.profile !== "personal" || row.senderCountry !== route.origin ||
    methods?.payOut !== "Bank deposit") return null;
  const usBank = route.origin === "US" && ticket.to !== "EUR";
  const target = ticket.to.toLowerCase();
  const id = usBank ? `xoom:usd-${target}-bank` : `xoom:${origin}-${target}-deposit`;
  const page = `https://www.xoom.com/${route.country}/send-money`;
  if (row.source.url !== `${page}?locale=en-${origin}` || row.product?.id !== id ||
    methods.payIn !== (usBank ? "US bank account (ACH)" : "Bank account")) return null;
  return page;
}
