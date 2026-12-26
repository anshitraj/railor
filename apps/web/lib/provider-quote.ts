import type { CustomerContext, PriceCheckResult, PriceRow } from "@railor/core";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { priceResponseMatches } from "./price-response";
import { isComparablePayout } from "./price-view";
import { hasPromotion } from "./price-display";
import { rail } from "./transfer-method";
import { formatCurrencyMoney } from "./format-provider-facts";

export const methods = {
  local_bank: "Bank transfer",
  wire: "Wire transfer",
  card: "Card",
  transfer_service: "Transfer app",
  any: "Any method",
};

export type QuoteInput = {
  from: string;
  to: string;
  amount: string;
  profile: CustomerContext["profile"];
  direction?: "send" | "receive";
  method: keyof typeof methods;
};

export function receivingInIndia({ to, profile, direction }: Pick<QuoteInput, "to" | "profile" | "direction">) {
  return to === "INR" && profile !== "personal" && direction !== "send";
}

export function quoteContext({ from, to, profile, method, direction }: QuoteInput): CustomerContext {
  const receiving = receivingInIndia({ to, profile, direction });
  return {
    profile, direction: receiving ? "receive" : "send",
    country: CURRENCY_HOME_COUNTRY[receiving ? to : from]!,
    purpose: profile === "personal" ? "personal" : "services",
    ...(receiving && method !== "any" ? { paymentMethod: method } : {}),
  };
}

export function priceQuery(input: QuoteInput) {
  const { from, to, amount } = input;
  if (from === to || !CURRENCY_HOME_COUNTRY[from] || !CURRENCY_HOME_COUNTRY[to] ||
      !/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 1_000_000_000) return null;
  return new URLSearchParams({ from, to, amount, market: "1", ...quoteContext(input),
    destinationCountry: CURRENCY_HOME_COUNTRY[to]! }).toString();
}

export function matchesComparison(result: PriceCheckResult, input: QuoteInput) {
  return !!result.input && Array.isArray(result.rows) && priceResponseMatches(result, {
    from: input.from, to: input.to, amount: Number(input.amount), market: true,
    destinationCountry: CURRENCY_HOME_COUNTRY[input.to], context: quoteContext(input),
  });
}

export function completePrice(row: PriceRow) {
  return isComparablePayout(row);
}

export function comparisonGap(rows: PriceRow[], to: string) {
  if (rows.length !== 2 || !rows.every(completePrice)) return null;
  const [left, right] = rows as [PriceRow, PriceRow];
  // A fee schedule can require a specific rail even when the rate feed
  // itself reports no transfer method. Keep these two sources distinct.
  const methods = (r: PriceRow) => r.observedMethods ?? (r.basis === "published" ? r.publishedMethods : undefined);
  const first = methods(left), second = methods(right);
  for (const field of ["payIn", "payOut"] as const) {
    const a = first?.[field], b = second?.[field];
    if (a && b && a !== b && (rail(a) === "Unknown" || rail(a) !== rail(b))) return null;
  }
  // Compare displayed minor units, including when the two providers round differently.
  const cents = Math.round(left.recipientAmount! * 100) - Math.round(right.recipientAmount! * 100);
  return { winner: cents === 0 ? null : cents > 0 ? 0 : 1, amount: formatCurrencyMoney(Math.abs(cents) / 100, to) };
}

export function priceLabel(row: PriceRow) {
  if (row.publicOffer) return "First transfer only";
  if (hasPromotion(row)) return "Discounted rate";
  if (row.basis === "market_estimate") return "Comparison estimate";
  if (!completePrice(row)) return row.basis === "live_public" ? "Public reference" : "Fee estimate";
  return { published: "Published estimate", live_public: "Public quote", exact: "Account quote", market_estimate: "Market estimate" }[row.basis];
}
