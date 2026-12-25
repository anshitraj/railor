import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";

const calculator = "https://www.currencyfair.com/business/en-us/";
const endpoint = "https://api.currencyfair.com/comparisonQuotes";
const pause = calculatorPause();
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

const positive = z.number().finite().positive();
const money = z.object({ amount: positive, scale: z.number().int().min(0).max(2) });
const seller = z.object({
  currencyFrom: z.literal("USD"), currencyTo: z.string(), type: z.literal("SELL"), amountInfo: money,
  currencyFair: z.object({
    transferFee: positive, amountInfo: money,
    rateInfo: z.object({ rate: positive, scale: z.number().int().min(1).max(8) }),
  }),
  statusMessage: z.null(), paymentMethods: z.null(),
  smartRates: z.object({ isFTTSmartRate: z.literal(false) }),
});

export async function usSupplierPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const product = route(input);
  if (!product || pause.active()) return null;
  const response = await fetcher(endpoint, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4_000),
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ currencyFrom: "USD", currencyTo: product.to, type: "SELL",
      amountInfo: { amount: String(input.amount), scale: 2 } }),
  });
  pause.record(response);
  if (response.status !== 201 || Number(response.headers.get("age")) > 0) return null;
  const result = seller.safeParse(await response.json());
  if (!result.success) return null;
  const data = result.data;
  const { transferFee, amountInfo: payout, rateInfo } = data.currencyFair;
  if (data.currencyTo !== product.to || data.amountInfo.amount !== input.amount || data.amountInfo.scale !== 2 ||
      payout.scale !== product.precision || (product.to === "EUR" && transferFee !== 3)) return null;
  // The SELL widget returns decimal amounts, including the recipient's NET
  // deposit. Scale describes formatting. The fee is taken AFTER conversion.
  const rate = rateInfo.rate;
  if (Math.abs(input.amount * rate - transferFee - payout.amount) > .5 * 10 ** -payout.scale + 1e-7) return null;
  const equivalent = transferFee / rate;
  if (!Number.isFinite(equivalent) || equivalent >= input.amount) return null;
  return {
    providerSlug: "currencyfair", providerName: "CurrencyFair Business",
    product: { id: product.id, label: "CurrencyFair Business · Standard transfer out" },
    optionScope: { from: "USD", to: product.to, amount: input.amount, profile: "business", selection: "published_band" },
    source: { label: "CurrencyFair Business US calculator", url: calculator },
    side: "payer", basis: "live_public", senderCountry: "US", partial: true,
    paymentMethods: ["local_bank", "transfer_service"], fundingLabel: "US bank transfer (ACH)",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    recipientAmount: payout.amount, rate, feeAmount: equivalent, feeCurrency: "USD",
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
