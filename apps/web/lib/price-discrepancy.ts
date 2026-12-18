import type { CustomerContext, PriceRow } from "@railor/core";

export const discrepancyReasons = [
  "Different exchange rate",
  "Additional fees",
  "Offer unavailable",
  "Incorrect delivery time",
  "Provider unavailable",
  "Other",
] as const;

/** Freeze the displayed quote when the form opens. Do not send the whole provider response. */
export function discrepancyQuote(row: PriceRow, transfer: {
  from: string;
  to: string;
  amount: number;
  profile?: CustomerContext["profile"];
  generatedAt?: string;
  direction?: CustomerContext["direction"];
  paymentMethod?: CustomerContext["paymentMethod"];
}) {
  return {
    from: transfer.from,
    to: transfer.to,
    amount: transfer.amount,
    profile: transfer.profile,
    generatedAt: transfer.generatedAt,
    direction: transfer.direction,
    paymentMethod: transfer.paymentMethod,
    provider: row.providerName,
    slug: row.providerSlug,
    product: row.product?.label,
    basis: row.basis,
    source: row.source.label,
    observedAt: row.observedAt || null,
    rateObservedAt: row.rateSource?.observedAt || null,
    payout: row.recipientAmount,
    rate: row.rate,
    fee: row.feeAmount,
    feeCurrency: row.feeCurrency,
    delivery: row.delivery,
    firstTransfer: Boolean(row.publicOffer),
    partial: row.partial,
  };
}

export type DiscrepancyQuote = ReturnType<typeof discrepancyQuote>;
