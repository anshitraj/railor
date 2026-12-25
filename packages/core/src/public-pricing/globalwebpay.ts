import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { globalWebPayRoute } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const base = "https://www.globalwebpay.com/calculator/";
const pause = calculatorPause();
const lifetime = 5 * 60_000;
// A newly introduced surcharge, offer or eligibility field changes what a
// complete bank price means. Require review before accepting a changed shape.
const catalogItem = z.strictObject({
  countryName: z.string().optional(), currencyName: z.string().optional(),
  countryId: z.guid(), currencyId: z.guid(),
  countryCode: z.string().regex(/^[A-Z]{2}$/), currencyCode: z.string().regex(/^[A-Z]{3}$/),
});
const money = z.number().finite().nonnegative();
const rateBand = z.strictObject({
  minValue: money, maxValue: money, fxRate: z.number().positive().finite(),
  minValueLocal: z.string().optional(), maxValueLocal: z.string().optional(), fxRateLocal: z.string().optional(),
});
const parameters = z.strictObject({
  fxRate: money.optional(), fxRateLocal: z.string().optional(), feeLocal: z.string().optional(), estimatedTime: money.optional(),
  fee: money, marginBands: z.array(rateBand).min(1).max(50),
  paymentMethods: z.array(z.strictObject({
    id: z.string().optional(), payinProvider: z.number().optional(),
    name: z.string(), isDefault: z.boolean(), fee: money,
    usesFundingPricing: z.boolean(), fundingFeeFixedAmount: money, fundingFeePercentage: money,
  })).min(1).max(20),
});
type Catalog = { source: string; markets: z.infer<typeof catalogItem>[] };
type Prices = { observed: number; fee: number; bands: z.infer<typeof rateBand>[] };

async function read(url: string, fetcher: typeof fetch, signal: AbortSignal, html = false) {
  if (pause.active()) return null;
  const type = html ? "text/html" : "application/json";
  const response = await fetcher(url, { method: "GET", headers: { Accept: type }, signal,
    cache: "no-store", credentials: "omit", redirect: "error" });
  pause.record(response);
  if (response.status !== 200 || (response.url && response.url !== url) ||
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== type ||
      Number(response.headers.get("content-length")) > 350_000) return null;
  const text = await response.text();
  return text.length > 350_000 ? null : { text, headers: response.headers };
}

// Read the public GBP dropdown and country list, never a session or account.
// The same currency can occur in dozens of countries. Both identifiers must
// come from the same unique menu item. Never take an endpoint from the page.
async function catalog(url: string, fetcher: typeof fetch, signal: AbortSignal): Promise<Catalog | null> {
  const page = await read(url, fetcher, signal, true);
  if (!page || !page.text.includes("Recipient gets") || !page.text.includes("Bank transfer")) return null;
  const menus = [...page.text.matchAll(/<select\b[^>]*\bid="SourceCurrency"[^>]*>([\s\S]*?)<\/select>/gi)];
  if (menus.length !== 1) return null;
  const options = [...menus[0]![1]!.matchAll(/<option value="([^"]+)">\s*GBP - Pound Sterling\s*<\/option>/g)];
  const source = z.guid().safeParse(options[0]?.[1]);
  if (options.length !== 1 || !source.success) return null;
  const response = await read(base + "gettargetcurrencies/" + source.data, fetcher, signal);
  if (!response) return null;
  const items: unknown = JSON.parse(response.text);
  if (!Array.isArray(items) || items.length > 1_000) return null;
  const markets = z.array(catalogItem).min(1).safeParse(items);
  return markets.success ? { source: source.data, markets: markets.data } : null;
}

async function prices(url: string, fetcher: typeof fetch, signal: AbortSignal, now: number): Promise<Prices | null> {
  const response = await read(url, fetcher, signal);
  if (!response) return null;
  // The public response is cacheable for five minutes. Retain its original
  // HTTP time even when the local cache or a shared cache serves it again.
  const age = Number(response.headers.get("age") ?? "0");
  const date = response.headers.get("date");
  if (!date) return null;
  const issued = Date.parse(date);
  if (!Number.isSafeInteger(age) || age < 0 || !Number.isFinite(issued) || issued > now + 60_000) return null;
  const observed = Math.min(issued, now - age * 1_000);
  if (now - observed >= lifetime) return null;
  const parsed = parameters.safeParse(JSON.parse(response.text));
  if (!parsed.success) return null;
  const { paymentMethods, fee, marginBands } = parsed.data;
  const defaults = paymentMethods.filter(method => method.isDefault);
  const bank = defaults[0];
  if (defaults.length !== 1 || !bank || bank.name !== "Bank transfer" || bank.fee !== fee ||
      !bank.usesFundingPricing || bank.fundingFeeFixedAmount !== 0 || bank.fundingFeePercentage !== 0 ||
      Math.abs(fee * 100 - Math.round(fee * 100)) > 1e-8 ||
      marginBands.some(band => band.minValue >= band.maxValue)) return null;
  return { fee, bands: marginBands, observed };
}

export async function globalWebPayPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const route = globalWebPayRoute(input);
  const time = now.getTime();
  if (!route || !Number.isFinite(time) || pause.active()) return null;
  const { country, to, url, profile } = route;
  const signal = AbortSignal.timeout(5_000);
  const getMarkets = () => catalog(url, fetcher, signal).catch(() => null);
  const map = cache ? await shared("globalwebpay:markets", v => v ? 30 * 60_000 : 15_000, getMarkets) : await getMarkets();
  if (!map) return null;
  const matches = map.markets.filter(m => m.countryCode === country && m.currencyCode === to);
  const market = matches[0];
  if (matches.length !== 1 || !market) return null;
  const endpoint = base + "getcalculatorparameters/" + [map.source, market.currencyId, market.countryId].join("/");
  const getPrices = () => prices(endpoint, fetcher, signal, time).catch(() => null);
  const board = cache ? await shared("globalwebpay:" + country + ":" + to, v => v ? 60_000 : 15_000, getPrices, fresh)
    : await getPrices();
  if (!board || board.observed > time + 60_000 || time - board.observed >= lifetime || board.fee >= input.amount) return null;

  // Verified against "You send" and "Recipient gets" on the provider's
  // calculator. The debit selects the rate band before subtracting the fee.
  // Skip overlaps and gaps. The headline FX and rounded label can both
  // differ from the full-precision price used for the deposit.
  const bands = board.bands.filter(b => input.amount >= b.minValue && input.amount <= b.maxValue);
  const rate = bands[0]?.fxRate;
  // The widget selects the first matching band. Singapore and New Zealand
  // also return unrelated bands between two touching intervals. Only allow
  // a nonadjacent pair if both rates yield exactly the same quote.
  const boundary = bands.length === 2 && bands[0]?.maxValue === input.amount &&
    bands[1]?.minValue === input.amount && (bands[0].fxRate === bands[1].fxRate ||
      board.bands.indexOf(bands[1]) === board.bands.indexOf(bands[0]) + 1);
  if (!rate || (bands.length !== 1 && !boundary)) return null;
  const cents = Math.round((input.amount - board.fee) * rate * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  const delivery = ["KES", "PHP", "CAD", "NZD", "SGD"].includes(to) ? "Same day" : to === "USD" ? "1 working day"
    : to === "ZAR" ? "1 working day after mandate" : "1–3 working days";
  return {
    basis: "live_public", side: "payer", providerSlug: "globalwebpay", providerName: "GlobalWebPay",
    senderCountry: "GB", product: { id: route.id, label: "GlobalWebPay · Local bank payment" },
    optionScope: { from: "GBP", to, amount: input.amount, profile, selection: "published_band" },
    observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" }, fundingLabel: "Bank transfer",
    paymentMethods: ["local_bank", "transfer_service"], feeCurrency: "GBP", feeAmount: board.fee,
    rate, recipientAmount: cents / 100, partial: true, totalCostPct: null, delivery,
    observedAt: new Date(board.observed).toISOString(), expiresAt: new Date(board.observed + lifetime).toISOString(),
    source: { label: "GlobalWebPay UK bank transfer calculator", url },
    notes: [
      "Calculated from the public bank transfer fee and rate for this amount, without a first-payment code. Check the final rate and your account limit before paying.",
      "Delivery starts once GlobalWebPay receives the funds and completes its checks.",
      ...(to === "ZAR" ? ["The recipient needs a South African Reserve Bank reporting mandate each year."] : []),
      ...(to === "USD" ? ["Use the US bank’s ACH routing number."] : []),
    ],
  };
}
