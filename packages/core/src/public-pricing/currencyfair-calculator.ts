import { z } from "zod";
import { calculatorPause } from "./calculator-pause.js";

const endpoint = "https://api.currencyfair.com/comparisonQuotes";
const pause = calculatorPause();

const positive = z.number().finite().positive();
const money = z.object({ amount: positive, scale: z.literal(2) });
const seller = z.object({
  currencyFrom: z.enum(["USD", "CHF"]), currencyTo: z.string(), type: z.literal("SELL"), amountInfo: money,
  currencyFair: z.object({
    transferFee: positive, amountInfo: money,
    rateInfo: z.object({ rate: positive, scale: z.number().int().min(1).max(8) }),
  }),
  statusMessage: z.null(), paymentMethods: z.null(),
  smartRates: z.object({ isFTTSmartRate: z.literal(false) }),
});

// The business account types use the same public SELL calculator. Share
// backoff across markets and keep funding eligibility in each product.
export async function currencyFairSell(fetcher: typeof fetch, from: "USD" | "CHF", to: string, amount: number) {
  if (pause.active()) return null;
  const response = await fetcher(endpoint, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4_000),
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ currencyFrom: from, currencyTo: to, type: "SELL",
      amountInfo: { amount: String(amount), scale: 2 } }),
  });
  pause.record(response);
  if (response.status !== 201 || Number(response.headers.get("age")) !== 0) return null;
  const parsed = seller.safeParse(await response.json());
  if (!parsed.success) return null;
  const sale = parsed.data;
  if (sale.currencyFrom !== from || sale.currencyTo !== to || sale.amountInfo.amount !== amount) return null;
  const { transferFee, amountInfo, rateInfo } = sale.currencyFair;
  const rate = rateInfo.rate;
  const equivalent = transferFee / rate;
  // The fee is taken in the payout currency after conversion. The returned
  // target is already net of this charge.
  if (!(equivalent > 0 && equivalent < amount) ||
      Math.abs(amount * rate - transferFee - amountInfo.amount) > .0050001) return null;
  return { rate, transferFee, equivalent, payout: amountInfo.amount };
}
