import type { PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { hasMissingFee, isFxOnlyReference } from "./price-sort";
import { formatCurrencyMoney } from "./format-provider-facts";

export const methods = {
  local_bank: "Bank transfer",
  wire: "Wire transfer",
  transfer_service: "Transfer app",
  any: "Any method",
};

export type QuoteInput = {
  from: string;
  to: string;
  amount: string;
  profile: "business" | "personal";
  method: keyof typeof methods;
};

export function priceQuery(input: QuoteInput) {
  const { from, to, amount, profile, method } = input;
  if (from === to || !CURRENCY_HOME_COUNTRY[from] || !CURRENCY_HOME_COUNTRY[to] ||
      !/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 100_000_000_000) return null;
  // The price engine models an Indian recipient's account and the payer's funding method.
  // Outgoing quotes are priced in the sending market instead.
  const receiving = to === "INR";
  const params = new URLSearchParams({
    from, to, amount, profile, market: "1",
    direction: receiving ? "receive" : "send",
    country: CURRENCY_HOME_COUNTRY[receiving ? to : from]!,
    destinationCountry: CURRENCY_HOME_COUNTRY[to]!,
    purpose: profile === "personal" ? "personal" : "services",
  });
  if (receiving && method !== "any") params.set("paymentMethod", method);
  return params.toString();
}

export function completePrice(row: PriceRow) {
  if (row.recipientAmount == null || !Number.isFinite(row.recipientAmount)) return false;
  if (hasMissingFee(row) || isFxOnlyReference(row) || row.basis === "market_estimate") return false;
  if (row.profileAssessment?.status === "not_supported") return false;
  if (row.basis === "live_public" && isCompleteLivePublicQuote(row)) return !row.publicOffer;
  return !row.partial && row.costComplete !== false && row.profileAssessment?.priceApplicable !== false && !row.missing?.length;
}

export function comparisonGap(rows: PriceRow[], to: string) {
  if (rows.length !== 2 || !rows.every(completePrice)) return null;
  const [left, right] = rows as [PriceRow, PriceRow];
  // Compare displayed minor units, including when the two providers round differently.
  const cents = Math.round(left.recipientAmount! * 100) - Math.round(right.recipientAmount! * 100);
  return { winner: cents === 0 ? null : cents > 0 ? 0 : 1, amount: formatCurrencyMoney(Math.abs(cents) / 100, to) };
}

export function priceLabel(row: PriceRow) {
  if (row.publicOffer) return "First transfer only";
  if (!completePrice(row)) return "Partial estimate";
  return { published: "Published estimate", live_public: "Public quote", exact: "Account quote", market_estimate: "Market estimate" }[row.basis];
}
