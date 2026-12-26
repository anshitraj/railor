import { z } from "zod";
import type { PriceCheckInput } from "../pricing.js";
import type { Estimate } from "./business-estimates.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const calculator = "https://www.decaf.so/supplier-payments";
const terms = "https://www.decaf.so/corridors";
const endpoint = "https://api.chat.decaf.so/api/public/reference-rates";
const pause = calculatorPause();
// This illustration uses a dated reference, not a live transfer quote.
// The provider reuses its observation across reads. Match the web's daily
// rate window, while requiring its own fresh flag and a recent source date.
const day = 86_400_000;

// Reviewed local routes in Decaf's supplier calculator. Its public fee is
// indicative. It does not price a business's account tier or deposit cost.
const destinations = new Map<string, readonly [string, string]>([
  ["MXN", ["MX", "SPEI"]], ["COP", ["CO", "local bank"]], ["BRL", ["BR", "PIX"]],
  ["DOP", ["DO", "local wire"]], ["JPY", ["JP", "local wire"]], ["PHP", ["PH", "PESONet"]],
  ["BDT", ["BD", "local wire"]], ["PKR", ["PK", "Raast"]], ["NGN", ["NG", "local bank"]],
  ["IDR", ["ID", "BI-FAST"]], ["VND", ["VN", "NAPAS"]],
]);

const decimal = z.string().regex(/^\d{1,9}(?:\.\d{1,12})?$/).transform(Number).pipe(z.number().finite().positive());
const responseSchema = z.object({
  baseCurrency: z.literal("USD"), sourceCurrency: z.enum(["USD", "EUR"]), destinationCurrency: z.string(),
  sourceCurrencyPerUsd: decimal, destinationCurrencyPerUsd: decimal, publicFeePercent: decimal,
  sourceDate: z.string().date(), observedAt: z.string().datetime({ offset: true }), freshness: z.literal("fresh"),
});

export type SupplierEstimate = Estimate & {
  from: string; to: string; amount: number; expiresAt: string; sourceDate: string;
};

async function read(from: string, to: string, fetcher: typeof fetch) {
  const params = new URLSearchParams({ sourceCurrency: from, destinationCurrency: to });
  const response = await fetcher(endpoint + "?" + params, {
    headers: { Accept: "application/json" }, cache: "no-store", credentials: "omit",
    redirect: "error", signal: AbortSignal.timeout(3_000),
  });
  pause.record(response);
  if (response.status !== 200 || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "") ||
      Number(response.headers.get("content-length")) > 8_192) return null;
  const text = await response.text();
  if (text.length > 8_192) return null;
  const parsed = responseSchema.safeParse(JSON.parse(text));
  if (!parsed.success) return null;
  const row = parsed.data;
  return row.sourceCurrency === from && row.destinationCurrency === to &&
    (from !== "USD" || row.sourceCurrencyPerUsd === 1) && row.publicFeePercent < 5 ? row : null;
}

export async function decafSupplierEstimate(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<SupplierEstimate | null> {
  const { sourceCurrency: from, destinationCurrency: to, destinationCountry, context, amount } = input;
  const market = destinations.get(to);
  if (!market || market[0] !== destinationCountry || !context || context.profile !== "business" ||
      context.direction !== "send" || context.purpose !== "services" || context.paymentMethod ||
      !(from === "USD" && context.country === "US" || from === "EUR" && context.country === "DE" && to === "JPY") ||
      !(amount >= 100 && amount <= 10_000) || Math.round(amount * 100) / 100 !== amount || pause.active()) return null;
  const load = () => read(from, to, fetcher).catch(() => null);
  const row = cache ? await shared("decaf:fx:" + from + ":" + to, v => v ? 60_000 : 15_000, load, fresh) : await load();
  if (!row || pause.denied()) return null;

  // A daily FX publication and a calculator read are different timestamps.
  // Show both. Never extend the provider's observation on cache hits.
  const observed = Date.parse(row.observedAt);
  const date = Date.parse(row.sourceDate);
  // Accept at most two prior UTC publication dates around bank holidays.
  const expires = Math.min(observed + day, date + 3 * day);
  if (!Number.isFinite(now.getTime()) || date > observed || observed > now.getTime() + 60_000 ||
      expires <= now.getTime()) return null;
  const rate = row.destinationCurrencyPerUsd / row.sourceCurrencyPerUsd;
  const charge = Math.round(amount * row.publicFeePercent) / 100;
  const principal = Math.round((amount - charge) * 100) / 100;
  const scale = to === "JPY" || to === "VND" || to === "IDR" ? 1 : 100;
  const value = Math.round(principal * rate * scale) / scale;
  if (!(charge > 0 && principal > 0 && value > 0) || !Number.isSafeInteger(Math.round(value * scale)) ||
      (to === "IDR" && value > 250_000_000) || (to === "VND" && value >= 500_000_000)) return null;

  return {
    slug: "decaf", name: "Decaf", plan: from + " balance", from, to, amount, value, rate, principal, charge,
    sourceDate: row.sourceDate, rateLabel: "Decaf reference FX for " + row.sourceDate + " · Observed",
    at: row.observedAt, expiresAt: new Date(expires).toISOString(), feesUrl: calculator, routeUrl: terms,
    note: "Uses Decaf’s public " + row.publicFeePercent + "% fee and an existing business balance. Funding is extra. " +
      "Confirm company eligibility for " + market[1] + ", the account fee, final rate and any bank deductions.",
  };
}
