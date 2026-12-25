import { currencyFairSell } from "./currencyfair-calculator.js";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";

const calculator = "https://www.currencyfair.com/business/en-us/";
// US ACH deposits carry no provider fee. Funding is documented separately,
// never reported as a method selected in the calculator or bank history.
const ach = "https://support.currencyfair.com/s/article/ACH-and-wire-transfer-for-US-Customers?language=en_US";
// The calculator still prices paused routes. Keep the US allowlist narrow until
// CurrencyFair confirms that the affected payouts have resumed.
// https://support.currencyfair.com/s/article/Temporary-update-to-transfers-for-IDR-INR-PHP-MXN-VND-and-KRW?language=en_US
const markets = new Map([
  ["EUR", "DE"], ["GBP", "GB"], ["CAD", "CA"], ["AUD", "AU"], ["SGD", "SG"],
  ["ZAR", "ZA"], ["AED", "AE"],
]);
function route(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry: country, context, amount } = input;
  if (sourceCurrency !== "USD" || !country || markets.get(to) !== country || context?.country !== "US" ||
      context.profile !== "business" || context.direction !== "send" || context.purpose !== "services" ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      amount < 100 || amount > 10_000 || Math.round(amount * 100) / 100 !== amount) return null;
  return { id: "currencyfair:us-" + country.toLowerCase() + "-business-ach", to, precision: 2 };
}

export async function usSupplierPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const product = route(input);
  if (!product) return null;
  const quote = await currencyFairSell(fetcher, "USD", product.to, input.amount);
  if (!quote || (product.to === "EUR" && quote.transferFee !== 3)) return null;
  const { transferFee, equivalent, rate, payout } = quote;
  return {
    providerSlug: "currencyfair", providerName: "CurrencyFair Business",
    product: { id: product.id, label: "CurrencyFair Business · Standard transfer out" },
    optionScope: { from: "USD", to: product.to, amount: input.amount, profile: "business", selection: "published_band" },
    source: { label: "CurrencyFair Business US calculator", url: calculator },
    side: "payer", basis: "live_public", senderCountry: "US", partial: true,
    paymentMethods: ["local_bank", "transfer_service"], fundingLabel: "US bank transfer (ACH)",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    recipientAmount: payout, rate, feeAmount: equivalent, feeCurrency: "USD",
    feeBreakdown: product.to + " " + transferFee + " deducted after conversion. The fee shown in USD is its equivalent.",
    observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 180_000).toISOString(),
    totalCostPct: null, delivery: null,
    notes: ["Fund your verified CurrencyFair Business account via domestic USD ACH. CurrencyFair charges no deposit fee. Funding can take 1–3 business days. The calculator deducts the transfer-out fee. Rates can change before funding and banks may charge separately."],
  };
}

export function usSupplierEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const product = route(input), scope = row.optionScope;
  if (!product || row.providerSlug !== "currencyfair" || row.product?.id !== product.id || row.source.url !== calculator ||
      row.basis !== "live_public" || row.senderCountry !== "US" || row.side !== "payer" || row.reportedDiscount || row.publicOffer ||
      scope?.from !== "USD" || scope.to !== product.to || scope.amount !== input.amount || scope.profile !== "business" ||
      scope.selection !== "published_band" || row.observedMethods?.payIn !== "" || row.observedMethods.payOut !== "Bank deposit" ||
      row.paymentMethods?.length !== 2 || row.paymentMethods[0] !== "local_bank" || row.paymentMethods[1] !== "transfer_service" ||
      row.fundingLabel !== "US bank transfer (ACH)" ||
      row.feeCurrency !== "USD" || !row.feeAmount || row.feeAmount <= 0 || row.feeAmount >= input.amount ||
      !row.rate || row.rate <= 0 || !row.recipientAmount || row.recipientAmount <= 0 ||
      (product.to === "EUR" && Math.abs(row.feeAmount * row.rate - 3) > 1e-8) ||
      Math.abs((input.amount - row.feeAmount) * row.rate - row.recipientAmount) > .5 * 10 ** -product.precision + 1e-7) return null;
  return { label: "CurrencyFair Business transfer-out pricing", url: calculator, reviewedOn: "2026-12-25",
    bankFunding: { label: "CurrencyFair US ACH deposits and fees", url: ach } };
}
