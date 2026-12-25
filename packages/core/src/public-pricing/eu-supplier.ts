import { currencyFairSell } from "./currencyfair-calculator.js";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";

const calculator = "https://www.currencyfair.com/convert/chf-to-usd";
const suppliers = "https://www.currencyfair.com/business/pay-international-suppliers";
const id = "currencyfair:ch-us-business-balance";

// Switzerland is accepted for registration. CHF deposits go through a non-local
// account and can lose money to intermediaries. Only price an existing balance.
// https://support.currencyfair.com/s/article/From-which-countries-does-CurrencyFair-allow-registrations-US1?language=en_US
// https://support.currencyfair.com/s/article/Are-there-any-fees-for-sending-money-into-CurrencyFair
function eligible({ context, sourceCurrency, destinationCurrency, destinationCountry, amount }: PriceCheckInput) {
  return sourceCurrency === "CHF" && destinationCurrency === "USD" && destinationCountry === "US" &&
    context?.country === "CH" && context.direction === "send" && context.profile === "business" &&
    context.purpose === "services" && (!context.paymentMethod || context.paymentMethod === "transfer_service") &&
    amount >= 100 && amount <= 10_000 && Math.round(amount * 100) / 100 === amount;
}

export async function euSupplierPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  if (!eligible(input)) return null;
  const quote = await currencyFairSell(fetcher, "CHF", "USD", input.amount);
  if (!quote) return null;
  const { transferFee, equivalent, rate, payout: amount } = quote;
  return {
    providerSlug: "currencyfair", providerName: "CurrencyFair Business",
    product: { id, label: "CurrencyFair Business · Existing CHF balance" },
    optionScope: { from: "CHF", to: "USD", amount: input.amount, profile: "business", selection: "published_band" },
    source: { label: "CurrencyFair CHF to USD calculator", url: calculator },
    side: "payer", basis: "live_public", senderCountry: "CH", partial: true,
    paymentMethods: ["transfer_service"], fundingLabel: "Existing CHF balance",
    observedMethods: { payIn: "Balance", payOut: "Bank deposit" },
    recipientAmount: amount, rate, feeAmount: equivalent, feeCurrency: "CHF",
    feeBreakdown: "USD " + transferFee + " deducted after conversion. The fee shown in CHF is its equivalent.",
    observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 180_000).toISOString(),
    totalCostPct: null, delivery: null,
    notes: ["Use CHF already held in a verified CurrencyFair Business account. New CHF deposits go to a non-local account and may incur intermediary fees. Confirm the final rate and any receiving bank charges."],
  };
}

export function euSupplierEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const scope = row.optionScope;
  if (!eligible(input) || row.providerSlug !== "currencyfair" || row.product?.id !== id || row.source.url !== calculator ||
      row.basis !== "live_public" || row.senderCountry !== "CH" || row.side !== "payer" || row.reportedDiscount || row.publicOffer ||
      scope?.from !== "CHF" || scope.to !== "USD" || scope.amount !== input.amount || scope.profile !== "business" ||
      scope.selection !== "published_band" || row.observedMethods?.payIn !== "Balance" || row.observedMethods.payOut !== "Bank deposit" ||
      row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "transfer_service" || row.fundingLabel !== "Existing CHF balance" ||
      row.feeCurrency !== "CHF" || !row.feeAmount || row.feeAmount <= 0 || row.feeAmount >= input.amount ||
      !row.rate || row.rate <= 0 || !row.recipientAmount || row.recipientAmount <= 0 || !Number.isFinite(row.recipientAmount) ||
      Math.abs((input.amount - row.feeAmount) * row.rate - row.recipientAmount) > .0050001) return null;
  return { label: "CurrencyFair Business supplier payments from a multi-currency account", url: suppliers, reviewedOn: "2026-12-25" };
}
