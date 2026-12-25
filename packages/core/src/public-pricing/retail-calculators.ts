import { arrivalMinutes, quotedDuration } from "./arrival.js";
import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { atlanticBusiness, orbitBusinessRoute, REMITBEE_BUSINESS, TRANSFERGO_BUSINESS } from "./business-send.js";
import { feeDeductedPayout, normalizeFeeOnTopPayout } from "./net-payout.js";
import { revolutMinorUnitDecimals } from "./revolut.js";
import { shared } from "./shared-cache.js";

const quoteLifetime = 15 * 60_000;
const sendwaveOrigins: Record<string, string> = { US: "USD", GB: "GBP", CA: "CAD", FR: "EUR", IT: "EUR", ES: "EUR", IE: "EUR", PT: "EUR", BE: "EUR", DE: "EUR", NL: "EUR" };
const sendwaveTargets: Record<string, [currency: string, page: string]> = {
  GH: ["GHS", "ghana"], KE: ["KES", "kenya"], NG: ["NGN", "nigeria"], PH: ["PHP", "philippines"],
  UG: ["UGX", "uganda"], TZ: ["TZS", "tanzania"], BD: ["BDT", "bangladesh"], LK: ["LKR", "sri-lanka"], SN: ["XOF", "senegal"],
  // Expanded destinations verified live HTTP 200 on sendwave.com/api/pricing/public (2026-11-26)
  IN: ["INR", "india"], PK: ["PKR", "pakistan"], MX: ["MXN", "mexico"], BR: ["BRL", "brazil"],
  CO: ["COP", "colombia"], VN: ["VND", "vietnam"], ID: ["IDR", "indonesia"], CI: ["XOF", "ivory-coast"],
  RW: ["RWF", "rwanda"], MA: ["MAD", "morocco"], PE: ["PEN", "peru"], EG: ["EGP", "egypt"],
  TH: ["THB", "thailand"], ET: ["ETB", "ethiopia"], NP: ["NPR", "nepal"], ZA: ["ZAR", "south-africa"],
  CM: ["XAF", "cameroon"], DO: ["DOP", "dominican-republic"], GT: ["GTQ", "guatemala"],
  HN: ["HNL", "honduras"], JM: ["JMD", "jamaica"], MW: ["MWK", "malawi"], ZM: ["ZMW", "zambia"],
  TN: ["TND", "tunisia"],
  // Expanded Eurasian destinations verified live HTTP 200 on sendwave.com/api/pricing/public (2026-12-19)
  AM: ["AMD", "armenia"], UZ: ["UZS", "uzbekistan"],
};
const lemfiTargets: ReadonlyArray<{ country: string; from: string; origin: string; to: string; path: string }> = [
  { country: "KE", from: "USD", origin: "US", to: "KES", path: "/en-us/international-money-transfer/kenya" },
  { country: "GH", from: "USD", origin: "US", to: "GHS", path: "/en-us/international-money-transfer/ghana" },
  { country: "NG", from: "USD", origin: "US", to: "NGN", path: "/en-us/international-money-transfer/nigeria" },
  { country: "NP", from: "GBP", origin: "GB", to: "NPR", path: "/en-gb/international-money-transfer/nepal" },
  // Expanded corridors verified live HTTP 200 on lemfi.com (2026-11-26 & 2026-11-29)
  { country: "PK", from: "USD", origin: "US", to: "PKR", path: "/en-us/international-money-transfer/pakistan" },
  { country: "BD", from: "USD", origin: "US", to: "BDT", path: "/en-us/international-money-transfer/bangladesh" },
  { country: "PH", from: "USD", origin: "US", to: "PHP", path: "/en-us/international-money-transfer/philippines" },
  { country: "BR", from: "USD", origin: "US", to: "BRL", path: "/en-us/international-money-transfer/brazil" },
  { country: "UG", from: "USD", origin: "US", to: "UGX", path: "/en-us/international-money-transfer/uganda" },
  { country: "EG", from: "USD", origin: "US", to: "EGP", path: "/en-us/international-money-transfer/egypt" },
  { country: "SN", from: "USD", origin: "US", to: "XOF", path: "/en-us/international-money-transfer/senegal" },
  { country: "CI", from: "USD", origin: "US", to: "XOF", path: "/en-us/international-money-transfer/ivory-coast" },
  { country: "CM", from: "USD", origin: "US", to: "XAF", path: "/en-us/international-money-transfer/cameroon" },
  { country: "TZ", from: "USD", origin: "US", to: "TZS", path: "/en-us/international-money-transfer/tanzania" },
  { country: "ET", from: "USD", origin: "US", to: "ETB", path: "/en-us/international-money-transfer/ethiopia" },
  { country: "RW", from: "USD", origin: "US", to: "RWF", path: "/en-us/international-money-transfer/rwanda" },
  { country: "VN", from: "USD", origin: "US", to: "VND", path: "/en-us/international-money-transfer/vietnam" },
  { country: "NG", from: "GBP", origin: "GB", to: "NGN", path: "/en-gb/international-money-transfer/nigeria" },
  { country: "GH", from: "GBP", origin: "GB", to: "GHS", path: "/en-gb/international-money-transfer/ghana" },
  { country: "KE", from: "GBP", origin: "GB", to: "KES", path: "/en-gb/international-money-transfer/kenya" },
  { country: "PK", from: "GBP", origin: "GB", to: "PKR", path: "/en-gb/international-money-transfer/pakistan" },
  { country: "BD", from: "GBP", origin: "GB", to: "BDT", path: "/en-gb/international-money-transfer/bangladesh" },
  { country: "PH", from: "GBP", origin: "GB", to: "PHP", path: "/en-gb/international-money-transfer/philippines" },
  { country: "UG", from: "GBP", origin: "GB", to: "UGX", path: "/en-gb/international-money-transfer/uganda" },
  { country: "TZ", from: "GBP", origin: "GB", to: "TZS", path: "/en-gb/international-money-transfer/tanzania" },
  { country: "EG", from: "GBP", origin: "GB", to: "EGP", path: "/en-gb/international-money-transfer/egypt" },
  { country: "SN", from: "GBP", origin: "GB", to: "XOF", path: "/en-gb/international-money-transfer/senegal" },
  { country: "BR", from: "GBP", origin: "GB", to: "BRL", path: "/en-gb/international-money-transfer/brazil" },
  { country: "CM", from: "GBP", origin: "GB", to: "XAF", path: "/en-gb/international-money-transfer/cameroon" },
  { country: "NG", from: "CAD", origin: "CA", to: "NGN", path: "/en-ca/international-money-transfer/nigeria" },
  { country: "GH", from: "CAD", origin: "CA", to: "GHS", path: "/en-ca/international-money-transfer/ghana" },
  { country: "KE", from: "CAD", origin: "CA", to: "KES", path: "/en-ca/international-money-transfer/kenya" },
  { country: "PK", from: "CAD", origin: "CA", to: "PKR", path: "/en-ca/international-money-transfer/pakistan" },
  { country: "PH", from: "CAD", origin: "CA", to: "PHP", path: "/en-ca/international-money-transfer/philippines" },
  { country: "BD", from: "CAD", origin: "CA", to: "BDT", path: "/en-ca/international-money-transfer/bangladesh" },
  { country: "UG", from: "CAD", origin: "CA", to: "UGX", path: "/en-ca/international-money-transfer/uganda" },
  // EU origins verified live HTTP 200 on lemfi.com (2026-11-29)
  { country: "NG", from: "EUR", origin: "DE", to: "NGN", path: "/en-de/international-money-transfer/nigeria" },
  { country: "NG", from: "EUR", origin: "FR", to: "NGN", path: "/en-fr/international-money-transfer/nigeria" },
  { country: "NG", from: "EUR", origin: "IE", to: "NGN", path: "/en-ie/international-money-transfer/nigeria" },
  { country: "NG", from: "EUR", origin: "ES", to: "NGN", path: "/en-es/international-money-transfer/nigeria" },
  { country: "NG", from: "EUR", origin: "IT", to: "NGN", path: "/en-it/international-money-transfer/nigeria" },
  { country: "NG", from: "EUR", origin: "NL", to: "NGN", path: "/en-nl/international-money-transfer/nigeria" },
  { country: "PK", from: "EUR", origin: "DE", to: "PKR", path: "/en-de/international-money-transfer/pakistan" },
  { country: "PK", from: "EUR", origin: "FR", to: "PKR", path: "/en-fr/international-money-transfer/pakistan" },
  { country: "PK", from: "EUR", origin: "IE", to: "PKR", path: "/en-ie/international-money-transfer/pakistan" },
  { country: "GH", from: "EUR", origin: "DE", to: "GHS", path: "/en-de/international-money-transfer/ghana" },
  { country: "KE", from: "EUR", origin: "DE", to: "KES", path: "/en-de/international-money-transfer/kenya" },
];
const careemCountries = new Set(["GB", "IN", "PK", "PH", "SA", "BD", "TR", "LB", "EG", "JO", "CA",
  "AT", "BE", "HR", "CY", "EE", "FI", "IT", "DE", "GR", "IE", "FR", "LV", "LI", "LU", "LT", "MC", "MT", "NL", "PT", "SM", "SK", "SI", "ES"]);
const careemUrl = "https://www.careem.com/en-AE/pay/sendmoney/";
const careemFees = "https://help.careem.com/hc/en-us/articles/12203235105043-Are-there-any-fees-for-sending-money-abroad";

function personalTransfer(input: PriceCheckInput) {
  return input.context?.profile === "personal" && input.context.purpose === "personal" ? input.context : null;
}

function recipientCountry(input: PriceCheckInput, origin: string, fallback?: string) {
  const context = personalTransfer(input);
  if (context?.direction === "send" && context.country === origin) return input.destinationCountry ?? fallback;
  if (context?.direction === "receive" && (!input.destinationCountry || input.destinationCountry === context.country)) return context.country;
  return undefined;
}

function publicPrice(now: Date): Pick<PriceRow, "basis" | "partial" | "totalCostPct" | "observedAt" | "expiresAt"> {
  return { basis: "live_public", partial: true, totalCostPct: null, observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + quoteLifetime).toISOString() };
}

// A missing timestamp can use the retrieval time. A supplied timestamp must
// stay attached to the quote, including when a cached feed is read again.
function observationTime(raw: string | null | undefined, now: Date, maxAge = quoteLifetime) {
  const at = raw == null ? now.getTime() : Date.parse(raw);
  if (!Number.isFinite(at) || at > now.getTime() + 60_000 || now.getTime() - at >= maxAge) return null;
  return { observed: new Date(at), expiresAt: new Date(Math.min(at + maxAge, now.getTime() + quoteLifetime)).toISOString() };
}

const decimal = z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number).pipe(z.number().finite());
const sendwaveQuote = z.object({
  baseExchangeRate: decimal.optional(),
  baseFeeAmount: decimal.optional(),
  effectiveExchangeRate: decimal,
  effectiveFeeAmount: decimal,
  effectiveSendAmount: decimal,
  payAmount: decimal,
  receiveAmount: decimal,
  sendBonusAmount: decimal,
  campaignsApplied: z.array(z.unknown()),
});
let sendwaveBlockedUntil = 0;

export async function sendwavePublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && context.paymentMethod !== "transfer_service")) return null;
  const origins = Object.keys(sendwaveOrigins).filter(code => sendwaveOrigins[code] === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const origin = context.direction === "send"
    ? context.country
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(code => code === "DE") ?? origins[0]
        : undefined;
  if (!origin || !origins.includes(origin) || Date.now() < sendwaveBlockedUntil) return null;
  const fallback = Object.keys(sendwaveTargets).find(code => sendwaveTargets[code]?.[0] === input.destinationCurrency);
  const country = recipientCountry(input, origin, input.destinationCurrency === "XOF" ? undefined : fallback);
  const target = country ? sendwaveTargets[country] : undefined;
  if (!country || !target || target[0] !== input.destinationCurrency) return null;

  const url = new URL("https://www.sendwave.com/api/pricing/public");
  url.search = new URLSearchParams({
    amountType: "SEND", amount: String(input.amount), sendCurrency: input.sourceCurrency, receiveCurrency: input.destinationCurrency,
    sendCountryIso2: origin.toLowerCase(), receiveCountryIso2: country.toLowerCase(), locale: "en",
  }).toString();
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(4_000), headers: { Accept: "application/json" } });
  if (response.status === 429) {
    const retry = response.headers.get("retry-after");
    const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? (Date.parse(retry) - Date.now()) / 1_000 : NaN;
    sendwaveBlockedUntil = Date.now() + (Number.isFinite(seconds) ? Math.max(seconds, 60) : 60) * 1_000;
  }
  if (!response.ok) return null;
  const parsed = sendwaveQuote.safeParse(await response.json());
  if (!parsed.success) return null;
  const amount = parsed.data;
  if (amount.effectiveSendAmount !== input.amount || amount.sendBonusAmount
    || amount.effectiveExchangeRate <= 0 || amount.receiveAmount <= 0
    || Math.abs(amount.payAmount - amount.effectiveSendAmount - amount.effectiveFeeAmount) > .011
    || Math.abs(amount.receiveAmount - input.amount * amount.effectiveExchangeRate) > Math.max(0.51, amount.receiveAmount * 0.002)) return null;
  const recipientAmount = normalizeFeeOnTopPayout(amount.receiveAmount, input.amount, amount.effectiveFeeAmount, amount.effectiveExchangeRate);
  if (!recipientAmount) return null;
  const isPromo = amount.campaignsApplied.length > 0;
  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now), expiresAt, providerSlug: "sendwave", providerName: "Sendwave", senderCountry: origin,
    product: { id: "sendwave:public-calculator", label: isPromo ? "Sendwave · intro welcome offer" : "Sendwave · public transfer calculator" },
    recipientAmount, feeAmount: amount.effectiveFeeAmount, feeCurrency: input.sourceCurrency, rate: amount.effectiveExchangeRate,
    paymentMethods: ["transfer_service"], delivery: null,
    source: { label: "Sendwave public calculator", url: `https://www.sendwave.com/en/countries/${target[1]}` },
    ...(isPromo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: "Debit card / bank", payoutMethod: "Bank or mobile wallet", displayUntil: expiresAt,
      standardRate: amount.baseExchangeRate, standardFee: amount.baseFeeAmount,
    } } : {}),
    notes: [
      "Sendwave’s website gives the amount, exchange rate and transfer fee for this route. Check the app for the funding and payout method at checkout.",
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ...(isPromo ? [`Includes Sendwave’s new-customer introductory rate${amount.baseExchangeRate ? ` (standard rate shown is ${amount.baseExchangeRate})` : ""}.`] : []),
    ],
  };
}

const index = z.number().int().nonnegative();
const references = z.object({ data: index });
const lemfiEnvelope = z.object({ failure: index, ageMs: index, quote: index });
const lemfiFields = z.object({ baseRate: index, rate: index, stale: index, promotion: index, fee: index });
const lemfiFee = z.object({ min: index, max: index, minTransactionAmount: index });

export async function lemfiPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && context.paymentMethod !== "transfer_service")) return null;
  const matching = lemfiTargets.filter((item) => item.from === input.sourceCurrency && item.to === input.destinationCurrency);
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const candidates = matching.filter((item) => {
    if (context.direction === "send" && context.country !== item.origin) return false;
    if (context.direction === "receive" && input.destinationCountry && input.destinationCountry !== context.country) return false;
    return wantedDest ? item.country === wantedDest : true;
  });
  const route = wantedDest
    ? candidates[0]
    : candidates.length === 1
      ? candidates[0]
      : undefined;
  if (!route) return null;
  const url = `https://lemfi.com${route.path}`;
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(4_000) });
  if (!response.ok) return null;
  const html = await response.text();
  const json = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) return null;
  // Nuxt uses index references for server-rendered calculator data.
  const data = z.array(z.unknown()).parse(JSON.parse(json));
  const root = references.safeParse(data[1]);
  if (!root.success) return null;
  const wrapper = data[root.data.data];
  const fields = Array.isArray(wrapper) && wrapper[0] === "ShallowReactive" && typeof wrapper[1] === "number" ? data[wrapper[1]] : wrapper;
  const pricing = z.object({ "currency-converter-v-0-0-0": index }).safeParse(fields);
  if (!pricing.success) return null;
  const envelope = lemfiEnvelope.safeParse(data[pricing.data["currency-converter-v-0-0-0"]]);
  if (!envelope.success || data[envelope.data.failure] !== null) return null;
  const quote = lemfiFields.safeParse(data[envelope.data.quote]);
  const age = data[envelope.data.ageMs];
  const httpAge = Number(response.headers.get("age") ?? 0) * 1_000;
  if (!quote.success || data[quote.data.stale] !== false || data[quote.data.promotion] !== null
    || typeof age !== "number" || age < 0 || !Number.isFinite(httpAge) || httpAge < 0 || age + httpAge >= quoteLifetime) return null;
  const rate = decimal.safeParse(data[quote.data.baseRate]);
  const fee = lemfiFee.safeParse(data[quote.data.fee]);
  if (!rate.success || rate.data <= 0 || data[quote.data.baseRate] !== data[quote.data.rate] || !fee.success) return null;
  const shownRate = htmlToText(html).match(new RegExp(`\\b1\\s+${route.from}\\s*=\\s*([\\d,.]+)\\s+${route.to}\\b`));
  if (!shownRate || Number(shownRate[1]?.replaceAll(",", "")) !== rate.data) return null;
  // The site's calculator prices the principal and displays a separate fee.
  // Support fixed fees (min === max) and threshold free-transfer corridors (max === 0 at/above minTransactionAmount, e.g. Pakistan).
  const minFee = z.number().finite().nonnegative().safeParse(data[fee.data.min]);
  const maxFee = z.number().finite().nonnegative().safeParse(data[fee.data.max]);
  const minAmount = z.number().finite().nonnegative().safeParse(data[fee.data.minTransactionAmount]);
  if (!minFee.success || !maxFee.success || !minAmount.success) return null;
  let appliedFee: number;
  if (minFee.data === maxFee.data) {
    if (input.amount < minAmount.data) return null;
    appliedFee = minFee.data;
  } else if (maxFee.data === 0 && minAmount.data > 0) {
    appliedFee = input.amount >= minAmount.data ? 0 : minFee.data;
  } else {
    return null;
  }
  const recipientAmount = feeDeductedPayout(input.amount, appliedFee, rate.data);
  if (!recipientAmount) return null;
  const observed = new Date(now.getTime() - age - httpAge);
  return {
    ...publicPrice(observed), providerSlug: "lemfi", providerName: "LemFi", senderCountry: route.origin,
    product: { id: "lemfi:public-calculator", label: "LemFi · website calculator" },
    recipientAmount, feeAmount: appliedFee, feeCurrency: route.from, rate: rate.data,
    paymentMethods: ["transfer_service"], delivery: null,
    source: { label: "LemFi public calculator", url },
    notes: [
      "Confirm the rate, payment method and transfer limit at checkout.",
      minFee.data !== maxFee.data && maxFee.data === 0
        ? `LemFi waives its ${route.from} ${minFee.data} fee on transfers of ${route.from} ${minAmount.data} or more for this corridor. Signup bonuses are excluded.`
        : "The website gives a standard rate and fixed fee for this currency pair. Signup bonuses are excluded.",
    ],
  };
}

const careemEntry = z.object({
  destinationCountry: z.string().regex(/^[A-Z]{2}$/), destinationCurrency: z.string().regex(/^[A-Z]{3}$/),
  rate: z.number().finite().positive(), fee: z.number().finite().nonnegative(),
  minAmount: z.number().finite().positive(), maxAmount: z.number().finite().positive(), estimatedTime: z.string().max(120),
});

async function careemRates(fetcher: typeof fetch) {
  const response = await fetcher("https://platform.careemapis.com/pubweb/api/remittance-widget-rates", {
    redirect: "error", signal: AbortSignal.timeout(4_000), headers: { Accept: "application/json" },
  });
  if (!response.ok) return [];
  const result = z.array(z.unknown()).safeParse(await response.json());
  return result.success ? result.data.flatMap(value => { const row = careemEntry.safeParse(value); return row.success ? [row.data] : []; }) : [];
}

export async function careemPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache: boolean): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency !== "AED" || (context.paymentMethod && !["transfer_service", "local_bank"].includes(context.paymentMethod))) return null;
  if (context.direction === "send" && context.country !== "AE") return null;
  const rates = await (cache ? shared("careem:remittance-widget", 30_000, () => careemRates(fetcher)) : careemRates(fetcher));
  const matching = rates.filter(rate => rate.destinationCurrency === input.destinationCurrency && careemCountries.has(rate.destinationCountry));
  const fallback = matching.length === 1 && !["USD", "EUR"].includes(input.destinationCurrency) ? matching[0]?.destinationCountry : undefined;
  const country = recipientCountry(input, "AE", fallback);
  const rate = matching.find(row => row.destinationCountry === country);
  if (!rate || input.amount < rate.minAmount || input.amount > rate.maxAmount) return null;
  return {
    ...publicPrice(now), providerSlug: "careem-pay", providerName: "Careem Pay", senderCountry: "AE",
    product: { id: "careem-pay:widget", label: "Careem Pay · UAE calculator reference" },
    recipientAmount: Math.round(input.amount * rate.rate * 100) / 100, feeAmount: null, feeCurrency: "AED", rate: rate.rate,
    feeBreakdown: `Website calculator shows a fixed fee of AED ${rate.fee}. The fee guide lists conditional fees and waivers. Confirm the charge in the app.`,
    paymentMethods: ["transfer_service", "local_bank"], delivery: rate.estimatedTime.replace(/^Money should arrive /, ""),
    source: { label: "Careem Pay public calculator", url: careemUrl },
    missing: ["Confirm the fee and rate for the selected account and funding method."],
    notes: ["The website calculator shows the recipient amount before any account-specific charge. Careem Plus and first-transfer offers can change fees and rates.", careemFees],
  };
}

/* -------------------------------------------------------------------------- */
/* Taptap Send                                                                 */
/* -------------------------------------------------------------------------- */

const money = z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number);
const taptapFees = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("standard"),
    flatFee: money.optional(),
    feePercent: money.optional(),
    maxFee: money.nullish(),
  }),
  z.object({ type: z.literal("tiered"), tiers: z.array(z.object({ fee: money, minValue: money })).min(1) }),
]);
const taptapRates = z.object({
  availableCountries: z.array(z.object({
    isoCountryCode: z.string().length(2),
    currency: z.string().length(3),
    corridors: z.array(z.object({ isoCountryCode: z.string().length(2), currency: z.string().length(3), fxRate: money, feeSchedule: z.unknown().optional() })),
  })),
});
type TaptapRates = z.infer<typeof taptapRates>;

async function taptapRatesLoad(fetcher: typeof fetch): Promise<TaptapRates> {
  // The same public rates file Taptap Send's website reads for its calculator.
  const response = await fetcher("https://api.taptapsend.com/api/fxRates", {
    redirect: "error", signal: AbortSignal.timeout(6_000),
    headers: { Accept: "application/json", "Appian-Version": "web/2022-05-03.0", "X-Device-Id": "web", "X-Device-Model": "web" },
  });
  if (!response.ok) throw new Error(`Taptap Send answered ${response.status}`);
  return taptapRates.parse(await response.json());
}

/** The fee Taptap Send publishes for this amount, or null when the route publishes none. */
export function taptapFee(schedule: unknown, amount: number): number | null {
  const parsed = taptapFees.safeParse(schedule);
  if (!parsed.success) return null;
  if (parsed.data.type === "standard") {
    const flat = parsed.data.flatFee ?? 0;
    const pct = parsed.data.feePercent ? (parsed.data.feePercent / 100) * amount : 0;
    const raw = flat + pct;
    const capped = parsed.data.maxFee != null ? Math.min(parsed.data.maxFee, raw) : raw;
    return Math.round(capped * 100) / 100;
  }
  const tier = [...parsed.data.tiers].sort((a, b) => b.minValue - a.minValue).find((item) => amount >= item.minValue);
  return tier ? tier.fee : null;
}

/**
 * Taptap Send's own published rate and fee for a person sending from one of
 * its sending countries. The fee is paid on top, so what arrives is the amount
 * times the rate. Routes without a published fee are shown with the fee left
 * for the app to confirm, never assumed to be free.
 */
export async function taptapSendPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache: boolean): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && context.paymentMethod !== "transfer_service")) return null;
  const rates = await (cache ? shared("taptap:fx-rates", 45_000, () => taptapRatesLoad(fetcher)) : taptapRatesLoad(fetcher)).catch(() => null);
  if (!rates) return null;
  const senders = rates.availableCountries.filter((country) => country.currency === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && senders.length > 1;
  const sender = context.direction === "send"
    ? senders.find((country) => country.isoCountryCode === context.country)
    : senders.length === 1
      ? senders[0]
      : representativeEuOrigin
        ? senders.find((country) => country.isoCountryCode === "DE") ?? senders[0]
        : undefined;
  if (!sender) return null;
  const corridors = sender.corridors.filter((corridor) => corridor.currency === input.destinationCurrency);
  const wanted = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const corridor = wanted ? corridors.find((item) => item.isoCountryCode === wanted) : corridors.length === 1 ? corridors[0] : undefined;
  if (!corridor || !(corridor.fxRate > 0) || !(input.amount > 0)) return null;
  const fee = taptapFee(corridor.feeSchedule, input.amount);
  const recipientAmount = feeDeductedPayout(input.amount, fee, corridor.fxRate);
  if (!recipientAmount) return null;
  return {
    ...publicPrice(now), providerSlug: "taptap-send", providerName: "Taptap Send", senderCountry: sender.isoCountryCode,
    product: { id: "taptap-send:public-rates", label: fee === null ? "Taptap Send · published rate" : "Taptap Send · published rate and fee" },
    recipientAmount, feeAmount: fee, feeCurrency: input.sourceCurrency, rate: corridor.fxRate,
    // Destination alone does not establish how the sender funds the transfer.
    paymentMethods: ["transfer_service"], delivery: null,
    source: { label: "Taptap Send published rates", url: "https://www.taptapsend.com/" },
    ...(fee === null ? { missing: ["Taptap Send doesn’t publish a fee for this route. Check it in the app."] } : {}),
    notes: [
      "Confirm the delivery method in Taptap Send.",
      fee !== null && fee > 0
        ? `Rate and fee as Taptap Send publishes them for sending from ${sender.isoCountryCode}. Net payout reflects the ${fee} ${input.sourceCurrency} fee deducted from a ${input.amount} ${input.sourceCurrency} budget (Taptap Send adds the fee on top at checkout).`
        : fee !== null
          ? `Rate and fee as Taptap Send publishes them for sending from ${sender.isoCountryCode}.`
          : `Rate as Taptap Send publishes it for sending from ${sender.isoCountryCode}. Confirm any transfer fee in the Taptap Send app.`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${sender.isoCountryCode === "DE" ? "Germany (DE)" : sender.isoCountryCode}.`] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Instarem (verified live HTTP 200 public calculator API on 2026-11-26)      */
/* -------------------------------------------------------------------------- */

const instaremOrigins: Record<string, { currency: string; sitePath: string }> = {
  US: { currency: "USD", sitePath: "en-us" },
  GB: { currency: "GBP", sitePath: "en-gb" },
  AU: { currency: "AUD", sitePath: "en-au" },
  SG: { currency: "SGD", sitePath: "en-sg" },
  CA: { currency: "CAD", sitePath: "en-ca" },
  MY: { currency: "MYR", sitePath: "en-my" },
  HK: { currency: "HKD", sitePath: "en-hk" },
  IN: { currency: "INR", sitePath: "en-in" },
  DE: { currency: "EUR", sitePath: "en-eu" },
  FR: { currency: "EUR", sitePath: "en-eu" },
  ES: { currency: "EUR", sitePath: "en-eu" },
  IT: { currency: "EUR", sitePath: "en-eu" },
  NL: { currency: "EUR", sitePath: "en-eu" },
  IE: { currency: "EUR", sitePath: "en-eu" },
  BE: { currency: "EUR", sitePath: "en-eu" },
  PT: { currency: "EUR", sitePath: "en-eu" },
  AT: { currency: "EUR", sitePath: "en-eu" },
  FI: { currency: "EUR", sitePath: "en-eu" },
  GR: { currency: "EUR", sitePath: "en-eu" },
  LU: { currency: "EUR", sitePath: "en-eu" },
  SK: { currency: "EUR", sitePath: "en-eu" },
  SI: { currency: "EUR", sitePath: "en-eu" },
  LT: { currency: "EUR", sitePath: "en-eu" },
  LV: { currency: "EUR", sitePath: "en-eu" },
  EE: { currency: "EUR", sitePath: "en-eu" },
  CY: { currency: "EUR", sitePath: "en-eu" },
  MT: { currency: "EUR", sitePath: "en-eu" },
  PL: { currency: "PLN", sitePath: "en-eu" },
  SE: { currency: "SEK", sitePath: "en-eu" },
  NO: { currency: "NOK", sitePath: "en-eu" },
  DK: { currency: "DKK", sitePath: "en-eu" },
  CZ: { currency: "CZK", sitePath: "en-eu" },
  HU: { currency: "HUF", sitePath: "en-eu" },
  RO: { currency: "RON", sitePath: "en-eu" },
};
const instaremDestinations = new Set([
  "INR", "PHP", "EUR", "GBP", "USD", "AUD", "SGD", "CAD", "MYR", "HKD", "MXN", "BRL",
  "BDT", "PKR", "LKR", "NPR", "VND", "IDR", "THB", "CNY", "JPY", "KRW", "NZD", "CHF", "PLN", "ZAR",
  // Verified live HTTP 200 on instarem.com/api/v1/public/transaction/computed-value (2026-11-29)
  "NGN", "KES", "GHS", "UGX", "COP", "PEN", "CLP", "ARS", "AED", "SAR", "TRY", "DOP", "GTQ",
]);
const instaremResponse = z.object({
  success: z.literal(true),
  data: z.object({
    country_code: z.string().length(2).optional(),
    source_currency: z.string().length(3),
    destination_currency: z.string().length(3),
    gross_source_amount: z.number().finite().positive(),
    destination_amount: z.number().finite().positive(),
    instarem_fx_rate: z.number().finite().positive().optional(),
    fx_rate: z.number().finite().positive(),
    fx_rate_last_updated: z.string().optional(),
    transaction_fee_amount: z.number().finite().nonnegative(),
    regular_transaction_fee_amount: z.number().finite().nonnegative().optional(),
    payment_method_fee_amount: z.number().finite().nonnegative().optional(),
    payout_method_fee_amount: z.number().finite().nonnegative().optional(),
    net_tax_amount: z.number().finite().nonnegative().optional(),
    first_instarem_transaction: z.boolean().optional(),
    regular_instarem_fx_rate: z.number().finite().positive().optional(),
    source_validation: z.unknown().optional(),
    destination_validation: z.unknown().optional(),
  }),
});

/**
 * Instarem's own public calculator endpoint. Verified live across US, GB, AU,
 * SG, EU, CA, MY, HK origins on 2026-11-26. Returns the live rate and default
 * transfer fee without requiring an account or browser automation.
 */
export async function instaremPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  if (!instaremDestinations.has(input.destinationCurrency) || input.sourceCurrency === input.destinationCurrency) return null;
  const origins = Object.entries(instaremOrigins).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(([code]) => code === "DE") ?? origins[0]
        : undefined;
  if (!originEntry) return null;
  const [origin, cfg] = originEntry;

  const url = new URL("https://www.instarem.com/api/v1/public/transaction/computed-value");
  url.search = new URLSearchParams({
    source_currency: input.sourceCurrency,
    destination_currency: input.destinationCurrency,
    source_amount: String(input.amount),
    country_code: origin,
  }).toString();
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) return null;
  const parsed = instaremResponse.safeParse(await response.json());
  if (!parsed.success) return null;
  const d = parsed.data.data;
  if ((d.country_code && d.country_code.toUpperCase() !== origin)
    || d.source_currency !== input.sourceCurrency || d.destination_currency !== input.destinationCurrency
    || Math.abs(d.gross_source_amount - input.amount) > 0.011) return null;
  const rate = d.instarem_fx_rate ?? d.fx_rate;
  const totalFee = Math.round(((d.transaction_fee_amount ?? 0) + (d.payment_method_fee_amount ?? 0) + (d.payout_method_fee_amount ?? 0) + (d.net_tax_amount ?? 0)) * 100) / 100;
  const feeOnTop = input.amount * rate;
  const feeInside = (input.amount - totalFee) * rate;
  const tol = Math.max(d.destination_amount * 0.01, 1);
  if (Math.abs(d.destination_amount - feeOnTop) > tol && Math.abs(d.destination_amount - feeInside) > tol) return null;
  const recipientAmount = normalizeFeeOnTopPayout(d.destination_amount, input.amount, totalFee, rate);
  if (!recipientAmount) return null;
  const promo = Boolean(d.first_instarem_transaction)
    || (d.regular_transaction_fee_amount != null && d.regular_transaction_fee_amount > d.transaction_fee_amount)
    || (d.regular_instarem_fx_rate != null && d.regular_instarem_fx_rate > 0 && Math.abs(d.regular_instarem_fx_rate - rate) / rate > 0.002);
  const time = observationTime(d.fx_rate_last_updated, now, 3_600_000);
  if (!time) return null;
  const { observed, expiresAt } = time;
  return {
    ...publicPrice(observed),
    expiresAt,
    providerSlug: "instarem",
    providerName: "Instarem",
    senderCountry: origin,
    product: { id: `instarem:${origin.toLowerCase()}-public`, label: "Instarem · public transfer calculator" },
    recipientAmount,
    feeAmount: totalFee,
    feeCurrency: input.sourceCurrency,
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: null,
    source: { label: "Instarem public calculator", url: `https://www.instarem.com/${cfg.sitePath}/` },
    ...(promo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: "Bank transfer", payoutMethod: "Bank deposit", displayUntil: expiresAt,
      standardRate: d.regular_instarem_fx_rate,
      standardFee: d.regular_transaction_fee_amount == null ? null : Math.round((totalFee - d.transaction_fee_amount + d.regular_transaction_fee_amount) * 100) / 100,
    } } : {}),
    missing: ["Confirm the exact funding method and final fee in your Instarem account."],
    notes: [
      `Read directly from Instarem’s public calculator for ${input.amount} ${input.sourceCurrency} → ${input.destinationCurrency}.`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ...(promo && d.regular_transaction_fee_amount != null ? [`Default public calculator includes a new-customer discount; regular transfer fee is ${d.regular_transaction_fee_amount} ${input.sourceCurrency}.`] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Ria Money Transfer (verified live HTTP 200 public calculator API 2026-11-26)*/
/* -------------------------------------------------------------------------- */

const riaOrigins: Record<string, string> = {
  US: "USD", GB: "GBP", AU: "AUD", CA: "CAD", NZ: "NZD", CH: "CHF", MY: "MYR", SG: "SGD",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN",
};
const riaDestinations: Record<string, string> = {
  IN: "INR", MX: "MXN", PH: "PHP", CO: "COP", NG: "NGN", PK: "PKR", BD: "BDT", NP: "NPR", LK: "LKR",
  BR: "BRL", PE: "PEN", CL: "CLP", AR: "ARS", DO: "DOP", GT: "GTQ", HN: "HNL", JM: "JMD",
  VN: "VND", ID: "IDR", TH: "THB", MY: "MYR", CN: "CNY",
  KE: "KES", GH: "GHS", UG: "UGX", TZ: "TZS", RW: "RWF", SN: "XOF", CI: "XOF", CM: "XAF", ET: "ETB", ZA: "ZAR", ZM: "ZMW",
  EG: "EGP", MA: "MAD", JO: "JOD", TR: "TRY", AE: "AED", SA: "SAR",
  GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR", PT: "EUR",
  PL: "PLN", RO: "RON", CZ: "CZK", HU: "HUF", UA: "UAH", GE: "GEL",
  AU: "AUD", CA: "CAD", US: "USD", SG: "SGD", JP: "JPY", KR: "KRW",
};
const RIA_APP_ID = "399AB2A7-F002-4069-BD24-960255517896";
const riaSessionShape = z.object({ authToken: z.object({ jwtToken: z.string().min(20) }) });
const riaCalcShape = z.object({
  model: z.object({
    transferDetails: z.object({
      selections: z.object({
        countryTo: z.string().length(2),
        currencyFrom: z.string().length(3),
        currencyTo: z.string().length(3),
        amountFrom: z.number().finite().positive(),
        paymentMethod: z.string().optional(),
        deliveryMethod: z.string().optional(),
      }),
      calculations: z.object({
        amountTo: z.number().finite().positive(),
        amountFrom: z.number().finite().positive(),
        exchangeRate: z.number().finite().positive(),
        exchangeRatePromo: z.number().finite().positive().nullish(),
        transferFee: z.number().finite().nonnegative(),
        totalFeesAndTaxes: z.number().finite().nonnegative(),
        taxAmount: z.number().finite().nonnegative().optional(),
        sendAmountLimit: z.object({
          minimumSendFromAmount: z.number().finite().nonnegative().optional(),
          maximumSendFromAmount: z.number().finite().positive().optional(),
        }).nullish(),
      }),
    }),
  }),
});

async function riaSessionToken(fetcher: typeof fetch, cache: boolean): Promise<string | null> {
  const load = async () => {
    const res = await fetcher("https://public.riamoneytransfer.com/Authorization/session", {
      redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store",
    });
    if (!res.ok) return null;
    const parsed = riaSessionShape.safeParse(await res.json());
    return parsed.success ? parsed.data.authToken.jwtToken : null;
  };
  return cache ? shared("ria:public-session", 10 * 60_000, load) : load();
}

/**
 * Ria Money Transfer's public calculator API. Verified live across US, GB, AU,
 * CA, and EU origins on 2026-11-26. Uses anonymous session JWT + BankAccount ->
 * BankDeposit calculation and flags first-transfer promotional rates honestly.
 */
export async function riaPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const origins = Object.entries(riaOrigins).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(([code]) => code === "DE") ?? origins[0]
        : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const destMatches = Object.entries(riaDestinations).filter(([, ccy]) => ccy === input.destinationCurrency);
  const destEntry = wantedDest
    ? destMatches.find(([code]) => code === wantedDest)
    : destMatches.length === 1 ? destMatches[0] : undefined;
  if (!destEntry || destEntry[0] === origin) return null;
  const [destCountry] = destEntry;

  const jwt = await riaSessionToken(fetcher, cache).catch(() => null);
  if (!jwt) return null;
  const response = await fetcher("https://public.riamoneytransfer.com/MoneyTransferCalculator/Calculate", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      IsoCode: origin,
      CultureCode: "en-US",
      AppId: RIA_APP_ID,
    },
    body: JSON.stringify({
      selections: {
        amountFrom: input.amount,
        amountTo: null,
        countryTo: destCountry,
        currencyFrom: input.sourceCurrency,
        currencyTo: input.destinationCurrency,
        deliveryMethod: "BankDeposit",
        paymentMethod: "BankAccount",
        promoCode: "",
        shouldCalcVariableRates: true,
      },
    }),
  });
  if (!response.ok) return null;
  const parsed = riaCalcShape.safeParse(await response.json());
  if (!parsed.success) return null;
  const { selections, calculations: calc } = parsed.data.model.transferDetails;
  if (selections.countryTo !== destCountry || selections.currencyFrom !== input.sourceCurrency
    || selections.currencyTo !== input.destinationCurrency || selections.amountFrom !== input.amount
    || calc.amountFrom !== input.amount || selections.paymentMethod !== "BankAccount"
    || selections.deliveryMethod !== "BankDeposit") return null;
  const minAmt = calc.sendAmountLimit?.minimumSendFromAmount;
  const maxAmt = calc.sendAmountLimit?.maximumSendFromAmount;
  if ((minAmt != null && input.amount < minAmt) || (maxAmt != null && input.amount > maxAmt)) return null;

  // Use the quoted rate itself. Dividing the payout by the send amount would
  // make a conflicting payout look reconciled and hide small promotions.
  const promoRate = calc.exchangeRatePromo && calc.exchangeRatePromo !== calc.exchangeRate ? calc.exchangeRatePromo : null;
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: input.destinationCurrency })
    .resolvedOptions().maximumFractionDigits ?? 2;
  const matches = (rate: number) => Math.abs(input.amount * rate - calc.amountTo) <= 0.5 * 10 ** -digits + 1e-8;
  const isPromo = promoRate != null && matches(promoRate);
  if (!isPromo && !matches(calc.exchangeRate)) return null;
  const effectiveRate = isPromo ? promoRate : calc.exchangeRate;

  const feeAmount = Math.round(calc.totalFeesAndTaxes * 100) / 100;
  const recipientAmount = normalizeFeeOnTopPayout(calc.amountTo, input.amount, feeAmount, effectiveRate);
  if (!recipientAmount) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  const localePath = origin === "US" ? "en-us" : origin === "GB" ? "en-gb" : origin === "AU" ? "en-au" : origin === "CA" ? "en-ca" : "en-us";
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "ria",
    providerName: "Ria Money Transfer",
    observedMethods: {
      payIn: "Bank account",
      payOut: "Bank deposit",
    },
    senderCountry: origin,
    product: { id: `ria:${origin.toLowerCase()}-bank`, label: isPromo ? "Ria · bank-funded welcome offer" : "Ria · bank transfer to bank deposit" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate: effectiveRate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: null,
    source: { label: "Ria public calculator", url: `https://www.riamoneytransfer.com/${localePath}/` },
    ...(calc.transferFee > calc.totalFeesAndTaxes ? { reportedDiscount: true } : {}),
    ...(isPromo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: "Bank account", payoutMethod: "Bank deposit", displayUntil: expiresAt,
      standardRate: calc.exchangeRate, standardFee: feeAmount,
    } } : {}),
    notes: [
      "Confirm the funding method, delivery time and final fee at checkout.",
      `Read directly from Ria’s public calculator for ${origin} → ${destCountry} (bank account to bank deposit).`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ...(isPromo ? [`Includes Ria’s new-customer promotional rate (${promoRate!.toFixed(4)}); standard bank-deposit rate shown is ${calc.exchangeRate}.`] : []),
      ...(maxAmt ? [`Ria’s calculator reports a ${minAmt ?? 1}–${maxAmt.toLocaleString("en-US")} ${input.sourceCurrency} online band for this route.`] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Western Union (verified live HTTP 200 public price catalog on 2026-11-26)   */
/* -------------------------------------------------------------------------- */

const wuOrigins: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", SG: "SGD", HK: "HKD", JP: "JPY",
  IN: "INR", MY: "MYR",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", CH: "CHF", MX: "MXN",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN",
  // Expanded origins verified live HTTP 200 on westernunion.com/wuconnect/prices/catalog (2026-12-19)
  AR: "ARS", BR: "BRL", CL: "CLP", PE: "PEN", PA: "USD", ID: "IDR", PH: "PHP",
  IS: "ISK", CZ: "CZK", HU: "HUF", RO: "RON",
  CY: "EUR", EE: "EUR", HR: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", SI: "EUR", SK: "EUR",
};
const wuDestinations: Record<string, string> = {
  IN: "INR", MX: "MXN", PH: "PHP", CO: "COP", NG: "NGN", PK: "PKR", BD: "BDT", NP: "NPR", LK: "LKR",
  BR: "BRL", PE: "PEN", CL: "CLP", AR: "ARS", DO: "DOP", GT: "GTQ", HN: "HNL", JM: "JMD", UY: "UYU",
  VN: "VND", ID: "IDR", TH: "THB", MY: "MYR", CN: "CNY", KH: "KHR", KZ: "KZT",
  KE: "KES", GH: "GHS", UG: "UGX", TZ: "TZS", RW: "RWF", SN: "XOF", CI: "XOF", CM: "XAF", ET: "ETB", ZA: "ZAR", ZM: "ZMW", MW: "MWK",
  EG: "EGP", MA: "MAD", TN: "TND", JO: "JOD", TR: "TRY",
  GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR", PT: "EUR",
  PL: "PLN", RO: "RON", CZ: "CZK", HU: "HUF", UA: "UAH", GE: "GEL",
  AU: "AUD", CA: "CAD", US: "USD", SG: "SGD", JP: "JPY", KR: "KRW", AE: "AED", SA: "SAR",
  // Expanded destinations verified live HTTP 200 on westernunion.com/wuconnect/prices/catalog (2026-12-19)
  AL: "ALL", AZ: "AZN", BH: "BHD", BO: "BOB", BW: "BWP", CR: "CRC", IL: "ILS", IS: "ISK",
  KW: "KWD", MU: "MUR", MZ: "MZN", OM: "OMR", PY: "PYG", QA: "QAR",
  EC: "USD", PA: "USD", SV: "USD", ZW: "USD",
  AT: "EUR", BE: "EUR", CY: "EUR", EE: "EUR", FI: "EUR", GR: "EUR", HR: "EUR",
  LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", SI: "EUR", SK: "EUR",
  CH: "CHF", DK: "DKK", NO: "NOK", SE: "SEK",
};
// PA finishes at an agent and GP is Google Pay. Neither proves bank funding.
const WU_BANK_FUND_IN = new Set(["AC", "EB", "PB", "IR", "BB", "IB", "BT", "PF", "FP"]);
const wuPayGroup = z.object({
  fund_in: z.string(),
  fx_rate: z.number().finite().positive(),
  send_amount: z.number().finite().positive(),
  receive_amount: z.number().finite().positive(),
  gross_fee: z.number().finite().nonnegative(),
  gross_amount: z.number().finite().positive().nullish(),
  base_fee: z.number().finite().nonnegative().optional(),
  min_amount: z.number().finite().nonnegative().optional(),
  max_amount: z.number().finite().positive().optional(),
});
const wuCatalogShape = z.object({
  services_groups: z.array(z.object({
    service: z.string(),
    service_name: z.string().optional(),
    fund_out: z.string().optional(),
    speed_days: z.union([z.string(), z.number()]).optional(),
    pay_groups: z.array(wuPayGroup).optional(),
  })),
});

/**
 * Western Union's public WUConnect price catalog API. Verified live HTTP 200
 * across US, GB, CA, AU origins on 2026-11-26. Prefers Direct to Bank payouts
 * funded via bank transfer (or lowest-fee online rail) over cash/credit card.
 */
export async function westernUnionPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "card", "transfer_service"].includes(context.paymentMethod))) return null;
  const origins = Object.entries(wuOrigins).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(([code]) => code === "DE") ?? origins[0]
        : input.sourceCurrency === "USD"
          ? origins.find(([code]) => code === "US")
          : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const destMatches = Object.entries(wuDestinations).filter(([, ccy]) => ccy === input.destinationCurrency);
  const destEntry = wantedDest
    ? destMatches.find(([code]) => code === wantedDest)
    : destMatches.length === 1
      ? destMatches[0]
      : input.destinationCurrency === "USD"
        ? destMatches.find(([code]) => code === "US")
        : undefined;
  if (!destEntry || destEntry[0] === origin) return null;
  const [destCountry] = destEntry;

  const response = await fetcher("https://www.westernunion.com/wuconnect/prices/catalog", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "Mozilla/5.0" },
    body: JSON.stringify({
      header_request: { version: "0.5", request_type: "PRICECATALOG", correlation_id: `railor-${origin}-${destCountry}` },
      sender: { client: "WUCOM", channel: "WWEB", funds_in: "*", curr_iso3: input.sourceCurrency, cty_iso2_ext: origin, send_amount: input.amount },
      receiver: { curr_iso3: input.destinationCurrency, cty_iso2_ext: destCountry, cty_iso2: destCountry },
      visit: { country: origin, language: "en" },
    }),
  });
  if (!response.ok) return null;
  const parsed = wuCatalogShape.safeParse(await response.json());
  if (!parsed.success || !parsed.data.services_groups.length) return null;

  // Market-specific bank rails on the local WU calculator. Never infer them
  // from a destination that accepts deposits or a generic payment preference.
  const bankFunded = (code: string) => WU_BANK_FUND_IN.has(code)
    || (origin === "GB" && code === "TR") || (origin === "DE" && code === "SF");
  const rankedGroups = [...parsed.data.services_groups]
    .filter((g) => (g.pay_groups?.length ?? 0) > 0)
    .sort((a, b) => {
      const score = (g: typeof a) => (g.service === "500" || g.fund_out === "500" ? 0 : g.service === "50A" ? 1 : 2);
      return score(a) - score(b);
    });
  for (const group of rankedGroups) {
    const valid = (group.pay_groups ?? []).filter((p) => {
      if (Math.abs(p.send_amount - input.amount) > 0.011) return false;
      if (p.min_amount != null && input.amount < p.min_amount) return false;
      if (p.max_amount != null && input.amount > p.max_amount) return false;
      const expected = input.amount * p.fx_rate;
      return Math.abs(p.receive_amount - expected) <= Math.max(p.receive_amount * 0.015, 2);
    });
    if (!valid.length) continue;
    const filtered = context.paymentMethod === "card"
      ? valid.filter((p) => p.fund_in === "DC" || p.fund_in === "CC")
      : valid;
    if (!filtered.length) continue;
    const bankFirst = filtered.sort((a, b) => {
      const rank = context.paymentMethod === "card"
        ? (p: typeof a) => (p.fund_in === "DC" ? 0 : 1)
        : (p: typeof a) => (bankFunded(p.fund_in) ? 0 : p.fund_in === "DC" ? 1 : 2);
      return rank(a) - rank(b) || a.gross_fee - b.gross_fee || b.receive_amount - a.receive_amount;
    });
    const best = bankFirst[0]!;
    const feeAmount = Math.round(best.gross_fee * 100) / 100;
    const recipientAmount = normalizeFeeOnTopPayout(best.receive_amount, input.amount, feeAmount, best.fx_rate);
    if (!recipientAmount) continue;
    const isBankPayout = group.service === "500" || group.fund_out === "500";
    const payoutName = group.service_name || (isBankPayout ? "Direct to Bank" : "Money transfer");
    const wuFundingLabel = bankFunded(best.fund_in)
      ? "Bank transfer"
      : best.fund_in === "DC"
        ? "Debit card"
        : best.fund_in === "CC"
          ? "Credit card"
          : undefined;
    const speedDaysNum = group.speed_days != null && String(group.speed_days).trim() !== "" ? Number(group.speed_days) : NaN;
    const delivery = group.service === "000"
      ? "Minutes (cash pickup)"
      : group.speed_days != null && String(group.speed_days).trim() !== ""
        ? (Number.isFinite(speedDaysNum) && speedDaysNum > 0
          ? (speedDaysNum === 1 ? "1 business day" : `Up to ${speedDaysNum} business days`)
          : String(group.speed_days))
        : null;
    const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
    // Preserve the quoted whole-unit receipt, never round an arbitrary payout
    // up ourselves. Require the catalog to independently confirm the debit.
    const principal = best.send_amount * best.fx_rate;
    const rounded = group.service === "500" && bankFunded(best.fund_in)
      && ((destCountry === "IN" && ["US", "GB", "DE", "CA"].includes(origin))
        || (destCountry === "MX" && origin === "US"))
      && best.send_amount === input.amount && best.gross_fee === feeAmount
      && best.gross_amount != null && Math.abs(best.gross_amount - input.amount - feeAmount) < 1e-8
      && best.receive_amount === Math.ceil(principal) && best.receive_amount > principal;
    return {
      ...publicPrice(now),
      expiresAt,
      providerSlug: "western-union",
      providerName: "Western Union",
      senderCountry: origin,
      product: { id: `western-union:${origin.toLowerCase()}-${group.service.toLowerCase()}`, label: `Western Union · ${payoutName}` },
      recipientAmount,
      feeAmount,
      feeCurrency: input.sourceCurrency,
      rate: best.fx_rate,
      ...(wuFundingLabel ? { fundingLabel: wuFundingLabel } : {}),
      observedMethods: { payIn: wuFundingLabel ?? "", payOut: isBankPayout ? "Bank deposit" : group.service === "000" ? "Cash pickup" : "" },
      ...(rounded && best.gross_amount != null ? { payoutRounding: {
        kind: "whole_up" as const, received: best.receive_amount, gross: best.gross_amount,
      } } : {}),
      ...(best.base_fee != null && best.base_fee > best.gross_fee ? { reportedDiscount: true } : {}),
      paymentMethods: bankFunded(best.fund_in)
        ? ["local_bank", "transfer_service"]
        : best.fund_in === "DC" || best.fund_in === "CC"
          ? ["card", "transfer_service"]
          : ["transfer_service"],
      delivery,
      source: { label: "Western Union price catalog", url: `https://www.westernunion.com/${origin.toLowerCase()}/en/web/send-money/start` },
      ...(best.gross_amount == null || Math.abs(best.gross_amount - input.amount - feeAmount) > 0.005
        ? { missing: ["Confirm total charges and taxes for this funding method."] } : {}),
      notes: [
        "Confirm your chosen funding method, taxes and delivery speed at checkout.",
        `Read directly from Western Union’s public price catalog for ${origin} → ${destCountry} (${payoutName}, pay-in code ${best.fund_in}).`,
        ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
        ...(rounded ? ["The quoted bank deposit includes rounding up to a whole destination currency unit."] : []),
        "Transfer fee is added on top of the amount sent. Promotional first-transfer waivers may differ in your Western Union account.",
      ],
    };
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* TransferGo (verified live HTTP 200 public booking quotes on 2026-11-26)     */
/* -------------------------------------------------------------------------- */

const tgOrigins: Record<string, string> = {
  GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR",
  PT: "EUR", AT: "EUR", FI: "EUR", GR: "EUR", CY: "EUR", LU: "EUR", MT: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR",
  PL: "PLN", NO: "NOK", SE: "SEK", DK: "DKK", CH: "CHF", RO: "RON", HU: "HUF", CZ: "CZK", BG: "BGN", HR: "EUR", TR: "TRY", IS: "ISK",
};
const tgDestinations: Record<string, string> = {
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR", GR: "EUR", CY: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR", HR: "EUR",
  GB: "GBP", PL: "PLN", RO: "RON", HU: "HUF", CZ: "CZK", BG: "BGN", TR: "TRY", UA: "UAH", GE: "GEL", MD: "MDL",
  IN: "INR", PK: "PKR", BD: "BDT", PH: "PHP", NP: "NPR", LK: "LKR",
  NG: "NGN", GH: "GHS", KE: "KES", UG: "UGX", ZA: "ZAR", MA: "MAD", EG: "EGP", CM: "XAF", SN: "XOF",
  MX: "MXN", BR: "BRL", CO: "COP", PE: "PEN", CL: "CLP",
  AU: "AUD", NZ: "NZD", CA: "CAD", US: "USD", SG: "SGD", MY: "MYR", TH: "THB", VN: "VND", ID: "IDR", CN: "CNY", AE: "AED",
  CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK",
  // Expanded global destinations verified live HTTP 200 on my.transfergo.com/api/booking/quotes (2026-12-06 & 2026-12-19)
  JP: "JPY", KR: "KRW", HK: "HKD", SA: "SAR", QA: "QAR", IL: "ILS", TW: "TWD",
  KZ: "KZT", UZ: "UZS", AM: "AMD", AZ: "AZN", KG: "KGS", AL: "ALL", DO: "DOP", EC: "USD", UY: "UYU", PY: "PYG",
  BO: "BOB", BW: "BWP", CI: "XOF", CR: "CRC", ET: "ETB", HN: "HNL", JM: "JMD", KH: "KHR", MU: "MUR", MW: "MWK", MZ: "MZN", RW: "RWF", TN: "TND", ZM: "ZMW",
};
// Booking may return a personal option even for business=1. Intersect its
// response with TransferGo's business list and the domestic currencies above.
// https://support.transfergo.com/hc/en-gb/articles/17823585407762
// https://support.transfergo.com/hc/en-gb/articles/27604579854866
const tgBusinessDestinations = new Set([
  "AU", "AT", "BE", "BG", "CA", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IN", "ID",
  "IE", "IL", "IT", "JP", "KE", "LV", "LT", "MX", "NP", "NL", "NZ", "NG", "NO", "PK", "PH", "PL",
  "PT", "QA", "RO", "SA", "SG", "SK", "SI", "ZA", "ES", "LK", "SE", "CH", "TR", "UA", "GB", "US",
]);
const tgNumber = z.union([z.number(), z.string().regex(/^\d+(\.\d+)?$/)]).transform(Number).pipe(z.number().finite());
const tgQuoteShape = z.object({
  options: z.array(z.object({
    code: z.string(),
    corridor: z.object({ fromCountry: z.string(), toCountry: z.string() }).nullish(),
    payIn: z.object({ code: z.string() }).nullish(),
    payOut: z.object({ code: z.string(), supportedTypes: z.array(z.string()).nullish() }).nullish(),
    isDefault: z.boolean().optional(),
    availability: z.object({
      isAvailable: z.boolean(),
      maxAmount: z.object({ value: tgNumber }).nullish(),
    }),
    promotion: z.object({ isApplied: z.boolean().optional(), isFxDiscountApplied: z.boolean().optional() }).nullish(),
    bookingToken: z.string().nullish(),
    swiftOurFee: z.object({ selected: z.boolean().optional() }).nullish(),
    visibility: z.object({ estimateLabel: z.string().nullish() }).nullish(),
    rate: z.object({ value: tgNumber, fromCurrency: z.string().nullish(), toCurrency: z.string().nullish() }),
    fee: z.object({ value: tgNumber, currency: z.string().nullish(), valueBeforeDiscount: tgNumber.nullish() }),
    sendingAmount: z.object({ value: tgNumber, currency: z.string().nullish() }),
    receivingAmount: z.object({ value: tgNumber, currency: z.string().nullish() }),
    totalSendingAmount: z.object({ value: tgNumber, currency: z.string().nullish() }).nullish(),
  })),
});
type TgOption = z.infer<typeof tgQuoteShape>["options"][number];

/**
 * The sender type TransferGo priced. Its quote repeats the request only inside
 * the booking token, which is read here as plain data and never sent back.
 */
function tgSenderType(option: TgOption): string | null {
  try {
    const claims = JSON.parse(Buffer.from(option.bookingToken?.split(".")[1] ?? "", "base64url").toString("utf8")) as
      { transferRoute?: { senderType?: unknown } };
    return typeof claims.transferRoute?.senderType === "string" ? claims.transferRoute.senderType : null;
  } catch {
    return null;
  }
}

/** Bank payouts by code. Nigeria and Pakistan use their own names for a local bank account. */
function tgBankPayout(option: TgOption, destination: string): boolean {
  const code = option.payOut?.code;
  return code === "iban" || code === "bankAccount" || code === "localBankAccount"
    || (destination === "NG" && code === "ngLocalAccountNgn") || (destination === "PK" && code === "pkAccount");
}

const TG_DELIVERY_LABELS: Record<string, string> = {
  in_minutes: "Minutes",
  should_arrive_in_one_hour: "1 hr",
  today: "Same day",
  in_one_business_day: "1 business day",
  in_two_business_days: "2 business days",
};

/**
 * TransferGo's live public booking quotes API. Verified HTTP 200 across GB/EU
 * origins -> EU, PL, IN, NG, TR on 2026-11-26. Supports personal and business.
 */
export async function transferGoPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const origins = Object.entries(tgOrigins).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(([code]) => code === "DE") ?? origins[0]
        : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const destMatches = Object.entries(tgDestinations).filter(([, ccy]) => ccy === input.destinationCurrency);
  const destEntry = wantedDest
    ? destMatches.find(([code]) => code === wantedDest)
    : destMatches.length === 1
      ? destMatches[0]
      : input.destinationCurrency === "USD"
        ? destMatches.find(([code]) => code === "US")
        : undefined;
  if (!destEntry || destEntry[0] === origin) return null;
  const [destCountry] = destEntry;

  // The calculator on transfergo.com/business adds business=1 to this request.
  const business = context.direction === "send" && context.profile === "business";
  const url = new URL("https://my.transfergo.com/api/booking/quotes");
  if (business && (origin === "CH" || !tgBusinessDestinations.has(destCountry))) return null;
  url.search = new URLSearchParams({
    fromCurrencyCode: input.sourceCurrency,
    toCurrencyCode: input.destinationCurrency,
    fromCountryCode: origin,
    toCountryCode: destCountry,
    amount: String(input.amount),
    calculationBase: "sendAmount",
    ...(business ? { business: "1" } : {}),
  }).toString();
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) return null;
  const parsed = tgQuoteShape.safeParse(await response.json());
  if (!parsed.success) return null;

  const available = parsed.data.options.filter((o) => {
    if (!o.availability.isAvailable) return false;
    if (business && o.payOut?.supportedTypes && !o.payOut.supportedTypes.some(t => t === "business" || t === "personal")) return false;
    if (context.paymentMethod === "local_bank" && !/^(bank|tink)-/.test(o.code)) return false;
    if ((o.corridor && (o.corridor.fromCountry !== origin || o.corridor.toCountry !== destCountry)) ||
        (o.rate.fromCurrency && o.rate.fromCurrency !== input.sourceCurrency) ||
        (o.rate.toCurrency && o.rate.toCurrency !== input.destinationCurrency) ||
        (o.sendingAmount.currency && o.sendingAmount.currency !== input.sourceCurrency) ||
        (o.receivingAmount.currency && o.receivingAmount.currency !== input.destinationCurrency) ||
        (o.totalSendingAmount?.currency && o.totalSendingAmount.currency !== input.sourceCurrency) ||
        (o.fee.currency && o.fee.currency !== input.sourceCurrency)) return false;
    if (o.fee.value < 0 || o.fee.value >= input.amount) return false;
    if (o.totalSendingAmount && Math.abs(o.totalSendingAmount.value - input.amount) > 0.005 &&
        Math.abs(o.totalSendingAmount.value - input.amount - o.fee.value) > 0.005) return false;
    if (o.payIn && !o.code.startsWith(`${o.payIn.code}-`)) return false;
    if (o.payOut && !o.code.endsWith(`-${o.payOut.code}`)) return false;
    if (o.availability.maxAmount && input.amount > o.availability.maxAmount.value) return false;
    if (Math.abs(o.sendingAmount.value - input.amount) > 0.011 || !(o.rate.value > 0) || !(o.receivingAmount.value > 0)) return false;
    const feeInside = (input.amount - o.fee.value) * o.rate.value;
    const feeOnTop = input.amount * o.rate.value;
    const tol = Math.max(o.receivingAmount.value * 0.01, 1);
    return Math.abs(o.receivingAmount.value - feeInside) <= tol || Math.abs(o.receivingAmount.value - feeOnTop) <= tol;
  });
  if (!available.length) return null;
  // Use the provider's exact selection. Generic accountIdentifier can include
  // different payout products, so it must never establish bank delivery.
  const option = available.find(o => (o.payIn?.code === "bank" || o.payIn?.code === "tink") && tgBankPayout(o, destCountry))
    ?? available.find((o) => o.code.startsWith("bank-") || o.code.startsWith("tink-"))
    ?? available.find((o) => o.isDefault)
    ?? available[0]!;
  const feeAmount = Math.round(option.fee.value * 100) / 100;
  const recipientAmount = normalizeFeeOnTopPayout(option.receivingAmount.value, input.amount, feeAmount, option.rate.value);
  if (!recipientAmount) return null;
  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  const estimateKey = option.visibility?.estimateLabel ?? "";
  const isCardPayIn = /^(card|debit|credit|apple|google)/i.test(option.code);
  const tgFundingLabel = isCardPayIn ? "Card" : "Bank transfer";
  const observedPayout = tgBankPayout(option, destCountry) ? "Bank deposit"
    : option.payOut?.code === "mobileWallet" || (option.payOut?.code === "keWallet" && destCountry === "KE") ? "Mobile wallet"
    : option.payOut?.code === "paymentLink" ? "Payment link"
    : option.payOut?.code === "zaAccount" && destCountry === "ZA" ? "SWIFT"
    : business && option.payOut?.supportedTypes && ["accountIdentifier", "phAccount"].includes(option.payOut.code)
      ? "Account transfer"
    : option.payOut?.code === "vgsCard" ? "Card" : "";
  const recipientCheck = business && !option.payOut?.supportedTypes?.includes("business")
    ? option.payOut?.supportedTypes?.includes("personal")
      ? "This option pays individuals only. It cannot be used to pay a company."
      : "Confirm the recipient account type with TransferGo."
    : null;
  const payoutCheck = observedPayout === "SWIFT" ? "Confirm intermediary bank and wire fees before sending."
    : observedPayout === "Payment link" ? "The recipient chooses how to collect the payment." : null;
  const missing = [recipientCheck, payoutCheck].filter((value): value is string => !!value);
  // A business request can return a retail price. The response must
  // independently identify the sender, payout, promotion and amount paid.
  // A zero fee leaves the debit unchanged when the optional total is absent.
  const matchesDebit = option.totalSendingAmount
    ? Math.abs(option.totalSendingAmount.value - input.amount) <= 0.005
    : option.fee.value === 0;
  const businessQuote = business && tgSenderType(option) === "business" && observedPayout === "Bank deposit" &&
    (option.payIn?.code === "bank" || option.payIn?.code === "tink") && matchesDebit &&
    Math.abs(option.sendingAmount.value - input.amount) <= 0.005 &&
    Math.abs((input.amount - option.fee.value) * option.rate.value - option.receivingAmount.value) <= 0.51 &&
    !!option.payOut?.supportedTypes?.includes("business") && !option.swiftOurFee?.selected &&
    option.promotion?.isApplied === false && !option.promotion.isFxDiscountApplied &&
    option.corridor?.fromCountry === origin && option.corridor.toCountry === destCountry &&
    option.rate.fromCurrency === input.sourceCurrency && option.rate.toCurrency === input.destinationCurrency &&
    option.fee.currency === input.sourceCurrency;
  const standardFee = option.fee.valueBeforeDiscount ?? feeAmount;
  const discount = Math.round((standardFee - feeAmount) * 100) / 100;
  const tgPaymentMethods: PriceRow["paymentMethods"] = isCardPayIn ? ["card", "transfer_service"] : ["local_bank", "transfer_service"];
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "transfergo",
    providerName: business ? "TransferGo Business" : "TransferGo",
    ...(missing.length ? { missing, costComplete: false } : {}),
    senderCountry: origin,
    ...(business ? { requestedProfile: "business" as const } : {}),
    ...(businessQuote ? { optionScope: { from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount, profile: "business" as const } } : {}),
    product: { id: `transfergo:${origin.toLowerCase()}-${destCountry.toLowerCase()}${business ? "-business" : ""}`,
      label: business ? "TransferGo Business" : isCardPayIn ? "TransferGo · card transfer" : "TransferGo · bank transfer" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate: option.rate.value,
    paymentMethods: tgPaymentMethods,
    observedMethods: { payIn: isCardPayIn || /^(bank|tink)-/.test(option.code) ? tgFundingLabel : "", payOut: observedPayout },
    ...(discount > 0 ? { feeItems: [{ label: "Transfer fee", amount: standardFee }, { label: "Discount", amount: -discount }] } : {}),
    delivery: TG_DELIVERY_LABELS[estimateKey] ?? null,
    source: business ? { label: "TransferGo Business calculator", url: TRANSFERGO_BUSINESS }
      : { label: "TransferGo public calculator", url: "https://www.transfergo.com/en/pricing" },
    ...(option.promotion?.isApplied || (business && option.promotion?.isFxDiscountApplied) ? business ? { reportedDiscount: true } :
      { publicOffer: { kind: "first_transfer" as const, fundingMethod: tgFundingLabel, payoutMethod: observedPayout || "Confirm delivery method", displayUntil: expiresAt } } : {}),
    notes: [
      "Confirm your chosen delivery speed and account eligibility in TransferGo.",
      `Read directly from TransferGo’s public quote engine for ${origin} → ${destCountry} (${option.code}).`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ...(option.promotion?.isApplied ? ["Includes a promotional discount applied by TransferGo’s public calculator."] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* NALA (verified live HTTP 200 public FX feed on 2026-11-26)                 */
/* -------------------------------------------------------------------------- */

const nalaOrigins: Record<string, string> = {
  US: "USD", GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  GR: "EUR", LU: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
};
const nalaFeedShape = z.object({
  data: z.array(z.object({
    source_currency: z.string().length(3),
    destination_currency: z.string().length(3),
    rate: tgNumber,
    provider_name: z.string(),
    created_at: z.string(),
  })),
});

async function loadNalaRates(fetcher: typeof fetch) {
  const res = await fetcher("https://partners-api.prod.nala-api.com/v1/fx/rates", {
    redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!res.ok) return null;
  const parsed = nalaFeedShape.safeParse(await res.json());
  return parsed.success ? parsed.data.data.filter((item) => item.provider_name === "NALA" && item.rate > 0) : null;
}

/**
 * NALA's live public FX rates feed (42 first-party NALA corridors across US, UK,
 * and EU -> Africa & South Asia). Verified live HTTP 200 on 2026-11-26.
 */
export async function nalaPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const origins = Object.entries(nalaOrigins).filter(([, ccy]) => ccy === input.sourceCurrency);
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length > 0
      ? origins.find(([code]) => code === "DE") ?? origins[0]
      : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const rates = await (cache ? shared("nala:fx-rates", 30_000, () => loadNalaRates(fetcher)) : loadNalaRates(fetcher)).catch(() => null);
  if (!rates) return null;
  const entry = rates.find((item) => item.source_currency === input.sourceCurrency && item.destination_currency === input.destinationCurrency);
  if (!entry) return null;
  const ts = Date.parse(entry.created_at);
  if (!Number.isFinite(ts) || now.getTime() - ts > 6 * 3_600_000 || ts > now.getTime() + 300_000) return null;

  return {
    ...publicPrice(new Date(ts)),
    expiresAt: new Date(now.getTime() + quoteLifetime).toISOString(),
    providerSlug: "nala",
    providerName: "NALA",
    senderCountry: origin,
    product: { id: `nala:${origin.toLowerCase()}-fx`, label: "NALA · live FX rate" },
    recipientAmount: Math.round(input.amount * entry.rate * 100) / 100,
    feeAmount: null,
    feeCurrency: input.sourceCurrency,
    feeBreakdown: "Often 0 fee above min (confirm in app)",
    rate: entry.rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Seconds to minutes",
    source: { label: "NALA live rates feed", url: "https://www.nala.com/" },
    missing: ["Any corridor-specific NALA transfer fee (shown in the NALA app before sending)."],
    notes: [
      `Read directly from NALA’s live public FX feed (${input.sourceCurrency} → ${input.destinationCurrency}).`,
      "NALA frequently waives fees above minimum thresholds; confirm any transfer fee and daily cap in the NALA app.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* BookMyForex (verified live HTTP 200 India outward TT wire card 2026-11-26) */
/* -------------------------------------------------------------------------- */

const bmfCardShape = z.object({
  type: z.literal("success"),
  result: z.array(z.object({
    currency_code: z.string().length(3),
    btt: z.union([z.string(), z.number()]).nullish(),
  })),
});

async function loadBookMyForexCard(fetcher: typeof fetch) {
  const res = await fetcher("https://www.bookmyforex.com/api/secure/v1/get-full-rate-card?city_code=DEL", {
    redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!res.ok) return null;
  const parsed = bmfCardShape.safeParse(await res.json());
  if (!parsed.success) return null;
  const map = new Map<string, number>();
  for (const row of parsed.data.result) {
    const btt = Number(row.btt);
    if (Number.isFinite(btt) && btt > 0) map.set(row.currency_code.toUpperCase(), btt);
  }
  return map;
}

/**
 * BookMyForex live India outward wire transfer (Buy TT) rate card. Covers 35+
 * destination currencies for INR outbound LRS transfers. Verified HTTP 200 2026-11-26.
 */
export async function bookMyForexPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || context.profile !== "personal" || context.direction !== "send" || context.country !== "IN") return null;
  if (input.sourceCurrency !== "INR" || input.destinationCurrency === "INR") return null;
  if (context.paymentMethod && !["local_bank", "wire", "transfer_service"].includes(context.paymentMethod)) return null;

  const rates = await (cache ? shared("bookmyforex:rate-card", 30_000, () => loadBookMyForexCard(fetcher)) : loadBookMyForexCard(fetcher)).catch(() => null);
  const inrPerUnit = rates?.get(input.destinationCurrency);
  if (!inrPerUnit || !(inrPerUnit > 0)) return null;
  const rate = Math.round((1 / inrPerUnit) * 1_000_000) / 1_000_000;
  const recipientAmount = Math.round((input.amount / inrPerUnit) * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  return {
    ...publicPrice(now),
    expiresAt: new Date(now.getTime() + quoteLifetime).toISOString(),
    providerSlug: "bookmyforex",
    providerName: "BookMyForex",
    senderCountry: "IN",
    product: { id: "bookmyforex:in-wire-tt", label: "BookMyForex · outward wire (TT rate)" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: "INR",
    feeBreakdown: "~₹320 + GST bank wire fee (+ LRS TCS)",
    rate,
    paymentMethods: ["local_bank", "wire"],
    delivery: "1–2 business days",
    source: { label: "BookMyForex live TT rate card", url: "https://www.bookmyforex.com/money-transfer/" },
    missing: ["Partner bank wire fee (~₹320 + GST), Nostro charges and statutory Indian LRS TCS."],
    notes: [
      `Uses BookMyForex’s live Buy TT (outward wire) rate of ₹${inrPerUnit.toFixed(4)} per 1 ${input.destinationCurrency}.`,
      "Excludes partner bank wire charges, Nostro charges, FX slab GST and applicable LRS TCS. Confirm total payable before booking.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Rextie (verified live HTTP 201 Peru USD<->PEN quote API on 2026-11-26)     */
/* -------------------------------------------------------------------------- */

const rextieQuoteShape = z.object({
  source_currency: z.enum(["USD", "PEN"]),
  target_currency: z.enum(["USD", "PEN"]),
  source_amount: tgNumber,
  target_amount: tgNumber,
  fx_rate_buy: tgNumber,
  fx_rate_sell: tgNumber,
  valid_until: z.string(),
  min_amount: tgNumber.optional(),
  max_amount: tgNumber.optional(),
});

/**
 * Rextie live Peru USD <-> PEN currency exchange quote API. Verified live
 * HTTP 201 on 2026-11-26 for both directions. Zero fixed service commission.
 */
export async function rextiePublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const pairOk = (input.sourceCurrency === "USD" && input.destinationCurrency === "PEN")
    || (input.sourceCurrency === "PEN" && input.destinationCurrency === "USD");
  if (!pairOk) return null;
  const context = input.context;
  if (context?.direction === "send" && context.country !== "PE") return null;
  if (context?.direction === "receive" && context.country !== "PE" && input.destinationCountry !== "PE") return null;
  if (context?.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;

  const response = await fetcher("https://app.rextie.com/api/v1/fxrates/rate/", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ source_currency: input.sourceCurrency, target_currency: input.destinationCurrency, source_amount: input.amount }),
  });
  if (!response.ok) return null;
  const parsed = rextieQuoteShape.safeParse(await response.json());
  if (!parsed.success) return null;
  const q = parsed.data;
  if (q.source_currency !== input.sourceCurrency || q.target_currency !== input.destinationCurrency
    || Math.abs(q.source_amount - input.amount) > 0.011 || !(q.target_amount > 0)) return null;
  if (q.min_amount != null && input.amount < q.min_amount) return null;
  if (q.max_amount != null && input.amount > q.max_amount) return null;
  const rate = input.sourceCurrency === "USD" ? q.fx_rate_buy : Math.round((1 / q.fx_rate_sell) * 1_000_000) / 1_000_000;
  const expected = input.sourceCurrency === "USD" ? input.amount * q.fx_rate_buy : input.amount / q.fx_rate_sell;
  if (Math.abs(q.target_amount - expected) > Math.max(q.target_amount * 0.005, 0.5)) return null;
  const validMs = Date.parse(q.valid_until);
  if (!(validMs > now.getTime())) return null;

  return {
    ...publicPrice(now),
    expiresAt: new Date(validMs).toISOString(),
    providerSlug: "rextie",
    providerName: "Rextie",
    senderCountry: "PE",
    product: { id: `rextie:${input.sourceCurrency.toLowerCase()}-${input.destinationCurrency.toLowerCase()}`, label: "Rextie · Peru online FX" },
    recipientAmount: Math.round(q.target_amount * 100) / 100,
    feeAmount: 0,
    feeCurrency: input.sourceCurrency,
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "10–15 minutes (same bank) to 24h",
    source: { label: "Rextie live FX calculator", url: "https://www.rextie.com/" },
    missing: ["Requires Peruvian bank accounts (BCP, Interbank, BBVA, BanBif or Scotiabank); interbank transfers outside supported banks may carry bank fees."],
    notes: [
      `Read directly from Rextie’s live Peru FX API ($0 fixed commission; buy ${q.fx_rate_buy} / sell ${q.fx_rate_sell} PEN per USD).`,
      "Requires a Peruvian USD and PEN bank account (BCP, Interbank, BBVA, BanBif or Scotiabank).",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Walutomat (verified live HTTP 200 Poland/EU 46-pair FX brief 2026-11-27)   */
/* -------------------------------------------------------------------------- */

const WALUTOMAT_COUNTRIES = new Set([
  "PL", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "SE", "DK", "NO",
  "CZ", "HU", "RO", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "LU", "GR", "CY", "MT", "CH", "GB",
]);
const walutomatBriefShape = z.array(z.object({
  pair: z.string().regex(/^[A-Z]{3}_[A-Z]{3}$/),
  bestOffers: z.object({
    bid_now: z.number().finite().positive(),
    ask_now: z.number().finite().positive(),
  }),
}));

async function loadWalutomatBrief(fetcher: typeof fetch) {
  const res = await fetcher("https://user.walutomat.pl/api/public/marketBrief", {
    redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!res.ok) return null;
  const parsed = walutomatBriefShape.safeParse(await res.json());
  return parsed.success ? parsed.data : null;
}

/**
 * Walutomat's live public 46-pair FX orderbook brief (Poland & EU personal and
 * business currency exchange). Verified live HTTP 200 on 2026-11-27.
 */
export async function walutomatPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  if (context.direction === "send") {
    if (!WALUTOMAT_COUNTRIES.has(context.country)) return null;
  } else {
    if (!WALUTOMAT_COUNTRIES.has(context.country) && input.sourceCurrency !== "PLN" && input.destinationCurrency !== "PLN") return null;
  }

  const brief = await (cache ? shared("walutomat:market-brief", 30_000, () => loadWalutomatBrief(fetcher)) : loadWalutomatBrief(fetcher)).catch(() => null);
  if (!brief) return null;
  const directKey = `${input.sourceCurrency}_${input.destinationCurrency}`;
  const inverseKey = `${input.destinationCurrency}_${input.sourceCurrency}`;
  const direct = brief.find((item) => item.pair === directKey);
  const inverse = direct ? undefined : brief.find((item) => item.pair === inverseKey);
  if (!direct && !inverse) return null;

  const rate = direct ? direct.bestOffers.bid_now : Math.round((1 / inverse!.bestOffers.ask_now) * 1_000_000) / 1_000_000;
  // Standard Walutomat exchange commission is 0.20% (lower for high volume).
  const feeAmount = Math.round(input.amount * 0.002 * 100) / 100;
  const recipientAmount = Math.round((input.amount - feeAmount) * rate * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  return {
    ...publicPrice(now),
    expiresAt: new Date(now.getTime() + quoteLifetime).toISOString(),
    providerSlug: "walutomat",
    providerName: "Walutomat",
    senderCountry: context.direction === "send" ? context.country : "PL",
    product: { id: `walutomat:${input.sourceCurrency.toLowerCase()}-${input.destinationCurrency.toLowerCase()}`, label: "Walutomat · live FX orderbook" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Immediate to 2 business days",
    source: { label: "Walutomat live orderbook", url: "https://www.walutomat.pl/" },
    missing: ["EUR", "PLN"].includes(input.destinationCurrency)
      ? ["Up to 5 free PLN/EUR SEPA withdrawals per month (1 PLN thereafter; confirm your monthly count in Walutomat)."]
      : ["Confirm bank payout rail fee (non-SEPA transfers carry a 9 PLN withdrawal fee)."],
    notes: [
      `Uses Walutomat’s live public best-${direct ? "bid" : "ask"} rate (${direct ? direct.bestOffers.bid_now : inverse!.bestOffers.ask_now}) minus Walutomat’s standard 0.20% exchange commission.`,
      "Bank withdrawal charges (0–9 PLN depending on SEPA vs non-SEPA) are separate.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Bitso (verified live HTTP 200 LatAm USD<->MXN/BRL/ARS/COP books 2026-11-27)*/
/* -------------------------------------------------------------------------- */

const BITSO_BOOKS: Record<string, string> = {
  MXN: "usd_mxn",
  BRL: "usd_brl",
  ARS: "usd_ars",
  COP: "usd_cop",
};
const bitsoSingleTickerShape = z.object({
  book: z.string(),
  bid: tgNumber,
  ask: tgNumber,
  created_at: z.string(),
});
const bitsoTickerEnvelopeShape = z.object({
  success: z.literal(true),
  payload: z.array(z.unknown()),
});

async function loadBitsoTickers(fetcher: typeof fetch) {
  const res = await fetcher("https://api.bitso.com/v3/ticker/", {
    redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!res.ok) return null;
  const envelope = bitsoTickerEnvelopeShape.safeParse(await res.json());
  if (!envelope.success) return null;
  const parsed: Array<z.infer<typeof bitsoSingleTickerShape>> = [];
  for (const item of envelope.data.payload) {
    const row = bitsoSingleTickerShape.safeParse(item);
    if (row.success) parsed.push(row.data);
  }
  return parsed.length ? parsed : null;
}

/**
 * Bitso live public orderbook rates for LatAm USD <-> MXN, BRL, ARS and COP
 * (Digital Dollars / USDC rails). Verified live HTTP 200 on 2026-11-27.
 */
export async function bitsoPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const isUsdToLatam = input.sourceCurrency === "USD" && Object.hasOwn(BITSO_BOOKS, input.destinationCurrency);
  const isLatamToUsd = input.destinationCurrency === "USD" && Object.hasOwn(BITSO_BOOKS, input.sourceCurrency);
  if (!isUsdToLatam && !isLatamToUsd) return null;
  const context = input.context;
  if (context?.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;

  const latamCcy = isUsdToLatam ? input.destinationCurrency : input.sourceCurrency;
  const bookName = BITSO_BOOKS[latamCcy]!;
  const tickers = await (cache ? shared("bitso:tickers", 30_000, () => loadBitsoTickers(fetcher)) : loadBitsoTickers(fetcher)).catch(() => null);
  const ticker = tickers?.find((t) => t.book === bookName);
  if (!ticker || !(ticker.bid > 0) || !(ticker.ask > 0)) return null;
  const ts = Date.parse(ticker.created_at);
  if (!Number.isFinite(ts) || now.getTime() - ts > 6 * 3_600_000 || ts > now.getTime() + 300_000) return null;

  const rate = isUsdToLatam ? ticker.bid : Math.round((1 / ticker.ask) * 1_000_000) / 1_000_000;
  const recipientAmount = Math.round((isUsdToLatam ? input.amount * ticker.bid : input.amount / ticker.ask) * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  return {
    ...publicPrice(new Date(ts)),
    expiresAt: new Date(now.getTime() + quoteLifetime).toISOString(),
    providerSlug: "bitso",
    providerName: "Bitso",
    product: { id: `bitso:${bookName}`, label: "Bitso · live orderbook FX" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: input.sourceCurrency,
    feeBreakdown: "Volume-tiered trading fee · 0 SPEI/Pix",
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Instant (SPEI/Pix) to 1 business day",
    source: { label: "Bitso live orderbook", url: "https://bitso.com/fees" },
    missing: ["Volume-tiered Bitso trading fee and any USD wire/rail deposit charge."],
    notes: [
      `Uses Bitso’s live ${bookName.toUpperCase()} best-${isUsdToLatam ? "bid" : "ask"} orderbook price (${isUsdToLatam ? ticker.bid : ticker.ask}).`,
      "MXN SPEI deposits and withdrawals are free; confirm volume-tiered trading fee and business/personal eligibility in Bitso.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Atlantic Money (verified live HTTP 200 public estimate API on 2026-11-29)  */
/* -------------------------------------------------------------------------- */

const ATLANTIC_ORIGINS: Record<string, string> = {
  GB: "GBP", AT: "EUR", BE: "EUR", DE: "EUR", ES: "EUR", FI: "EUR", FR: "EUR",
  IE: "EUR", IT: "EUR", NL: "EUR", PT: "EUR", LU: "EUR", GR: "EUR", SK: "EUR", SI: "EUR",
  EE: "EUR", LV: "EUR", LT: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
};
/** Countries Atlantic Money pays out to in each currency. Its public estimate takes a currency only, so the country has to be checked here. */
export const ATLANTIC_DESTINATIONS: Record<string, string[]> = {
  USD: ["US"], AUD: ["AU"], CAD: ["CA"], INR: ["IN"], NOK: ["NO"], SEK: ["SE"], DKK: ["DK"], PLN: ["PL"], GBP: ["GB"], CZK: ["CZ"],
  EUR: ["DE", "FR", "ES", "IT", "NL", "BE", "PT", "IE", "AT", "FI", "GR", "LU", "EE", "LT", "LV", "SK", "SI", "MT", "CY", "HR"],
};
const atlanticMoneyValue = z.object({ amount: tgNumber, currency: z.object({ code: z.string().length(3) }) });
const atlanticEstimateShape = z.object({
  payload: z.object({
    results: z.array(z.object({
      deliveryOption: z.object({ type: z.string(), deliveryDate: z.string().optional(), isInstant: z.boolean().optional() }),
      entryMode: z.string().optional(),
      checks: z.array(z.unknown()).optional(),
      fixedFee: atlanticMoneyValue.nullish(),
      fixedFeeWithoutPromo: atlanticMoneyValue.nullish(),
      sourceMoney: atlanticMoneyValue,
      destinationMoney: atlanticMoneyValue,
      totalFee: atlanticMoneyValue,
      quote: z.object({ rate: tgNumber, expiresAt: z.string().optional(), type: z.string().optional() }),
    })),
  }),
});

/**
 * Atlantic Money's live public transfer estimate API (UK + EEA sending GBP/EUR
 * to 9 major payout currencies with flat £3/€3 fee at mid-market FX). Supports
 * both personal and business transfers. Verified live HTTP 200 on 2026-11-29.
 */
export async function atlanticMoneyPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const payoutCountries = ATLANTIC_DESTINATIONS[input.destinationCurrency];
  if (!payoutCountries || input.sourceCurrency === input.destinationCurrency) return null;
  if (input.amount > 1_000_000) return null;
  const originEntries = Object.entries(ATLANTIC_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const originEntry = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length > 0
      ? originEntries.find(([code]) => code === "DE") ?? originEntries[0]
      : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const business = context.direction === "send" && context.profile === "business";
  const destination = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  if (origin === "CY" && input.destinationCurrency === "USD") return null;
  if (destination && !payoutCountries.includes(destination)) return null;
  // The business pages list INR as well as the original local currencies.
  // The consumer calculator alone cannot confirm a business payout in CZK.
  if (business && (!destination || input.destinationCurrency === "CZK")) return null;

  const url = new URL("https://api.atlantic.money/gw/transfer/public/v2/estimate");
  url.search = new URLSearchParams({
    sourceCurrencyCode: input.sourceCurrency,
    destinationCurrencyCode: input.destinationCurrency,
    amount: String(input.amount),
    entryMode: "source",
  }).toString();
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(4_500), headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) return null;
  const parsed = atlanticEstimateShape.safeParse(await response.json());
  if (!parsed.success) return null;
  const standard = parsed.data.payload.results.find((r) => r.deliveryOption.type === "standard");
  if (!standard) return null;
  if (standard.sourceMoney.currency.code !== input.sourceCurrency || standard.destinationMoney.currency.code !== input.destinationCurrency
    || Math.abs(standard.sourceMoney.amount - input.amount) > 0.011 || !(standard.quote.rate > 0) || !(standard.destinationMoney.amount > 0)) return null;
  const expMs = standard.quote.expiresAt === undefined ? Infinity : Date.parse(standard.quote.expiresAt);
  if (!(expMs > now.getTime()) || standard.totalFee.currency.code !== input.sourceCurrency) return null;
  const fee = standard.totalFee.amount;
  if (fee < 0 || fee >= input.amount || (standard.entryMode && standard.entryMode !== "source")) return null;
  const expected = (input.amount - fee) * standard.quote.rate;
  if (Math.abs(standard.destinationMoney.amount - expected) > Math.max(0.5, standard.destinationMoney.amount * 0.005)) return null;

  // The UK/EU business sites offer the same flat standard tariff. Verify
  // the amount, unpromoted fee and open-market rate in the returned option.
  const discount = !!standard.fixedFeeWithoutPromo && standard.fixedFeeWithoutPromo.amount > fee;
  const scoped = business && standard.entryMode === "source" && standard.checks?.length === 0 &&
    standard.quote.type === "live" && Number.isFinite(expMs) && fee === 3 &&
    [standard.fixedFee, standard.fixedFeeWithoutPromo].every(f => f?.amount === fee && f.currency.code === input.sourceCurrency) &&
    Math.abs(standard.sourceMoney.amount - input.amount) < 0.005 &&
    Math.abs(standard.destinationMoney.amount - expected) <= 0.01;
  const expiresAt = new Date(Math.min(expMs, now.getTime() + quoteLifetime)).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "atlantic-money",
    ...(standard.quote.type === "frozen" || (business && !scoped) ? { costComplete: false } : {}),
    ...(discount ? { reportedDiscount: true } : {}),
    ...(business ? { requestedProfile: "business" } : {}),
    ...(scoped ? {
      optionScope: { from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount, profile: "business" },
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" },
    } : {}),
    providerName: "Atlantic Money",
    senderCountry: origin,
    fundingLabel: "Bank transfer",
    product: { id: `atlantic-money:${origin.toLowerCase()}-standard`, label: "Atlantic Money · standard transfer" },
    recipientAmount: Math.round(standard.destinationMoney.amount * 100) / 100,
    feeAmount: Math.round(fee * 100) / 100,
    feeCurrency: standard.totalFee.currency.code,
    rate: standard.quote.rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: standard.deliveryOption.isInstant ? "Instant" : quotedDuration(arrivalMinutes(standard.deliveryOption.deliveryDate, now)),
    source: { label: business ? "Atlantic Money Business" : "Atlantic Money public estimate API",
      url: business ? atlanticBusiness(origin) : origin === "GB" ? "https://atlantic.money/gb/en/" : "https://atlantic.money/eu/en/" },
    notes: [
      "Account verification applies. Optional express delivery costs extra.",
      `Read directly from Atlantic Money’s live estimate API (${origin} → ${input.destinationCurrency}, flat ${standard.totalFee.currency.code} ${fee} standard fee, 0% FX markup).`,
      ...(standard.quote.type === "frozen" ? ["FX markets are currently closed; Atlantic Money displays its frozen interbank rate until markets reopen."] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Send by Flutterwave (verified live HTTP 200 public rate API on 2026-11-29) */
/* -------------------------------------------------------------------------- */

const FLW_ORIGINS: Record<string, string> = {
  GB: "GBP", US: "USD",
  AT: "EUR", BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", ES: "EUR", FI: "EUR", FR: "EUR",
  GR: "EUR", HR: "EUR", IE: "EUR", IT: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", NL: "EUR",
  PT: "EUR", SI: "EUR", SK: "EUR",
};
const FLW_TARGETS: Record<string, string> = {
  NG: "NGN", KE: "KES", GH: "GHS", ZA: "ZAR", EG: "EGP", RW: "RWF", CM: "XAF", CI: "XOF", SN: "XOF", MW: "MWK",
  GB: "GBP", US: "USD",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR",
  AT: "EUR", BE: "EUR", CY: "EUR", EE: "EUR", FI: "EUR", GR: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", PT: "EUR", SI: "EUR", SK: "EUR",
};
const flwPairShape = z.object({
  data: z.array(z.object({
    fromCountryIso: z.string(),
    toCountryIso: z.string(),
    fromCurrencyCode: z.string(),
    toCurrencyCode: z.string(),
    fees: z.array(z.object({ feetype: z.string().optional(), fee: z.number().finite().nonnegative() })).optional(),
  })),
});
const flwRateShape = z.object({
  succeeded: z.literal(true),
  servertime: z.string().optional(),
  data: z.object({
    fromCurrency: z.string().length(3),
    toCurrency: z.string().length(3),
    fromAmount: z.number().finite().positive(),
    toAmount: z.number().finite().positive(),
    minAmount: z.number().finite().nonnegative().optional(),
    rate: z.number().finite().positive(),
  }),
});

async function loadFlwPair(origin: string, dest: string, fetcher: typeof fetch) {
  const res = await fetcher(`https://sendgateway.myflutterwave.com/api/v1/config/countrypairs/${origin}?to=${dest}`, {
    redirect: "error", signal: AbortSignal.timeout(4_000), headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!res.ok) return null;
  const parsed = flwPairShape.safeParse(await res.json());
  return parsed.success ? parsed.data.data : null;
}

/**
 * Send by Flutterwave live public exchange-rate API (UK, US & EU -> Nigeria,
 * Kenya, South Africa, Egypt, Rwanda, Cameroon, Senegal, Côte d'Ivoire, etc.).
 * Verified live HTTP 200 on 2026-11-29.
 */
export async function flutterwaveSendPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const originEntries = Object.entries(FLW_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originEntries.length > 1;
  const originEntry = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length === 1
      ? originEntries[0]
      : representativeEuOrigin
        ? originEntries.find(([code]) => code === "DE") ?? originEntries[0]
        : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const targetMatches = Object.entries(FLW_TARGETS).filter(([, ccy]) => ccy === input.destinationCurrency);
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const targetEntry = wantedDest
    ? targetMatches.find(([code]) => code === wantedDest)
    : targetMatches.length === 1 ? targetMatches[0] : undefined;
  if (!targetEntry || targetEntry[0] === origin) return null;
  const [destCountry] = targetEntry;

  const pairs = await (cache ? shared(`flw-send:pair:${origin}:${destCountry}`, 60_000, () => loadFlwPair(origin, destCountry, fetcher)) : loadFlwPair(origin, destCountry, fetcher)).catch(() => null);
  const pair = pairs?.find((p) => p.fromCountryIso === origin && p.toCountryIso === destCountry
    && p.fromCurrencyCode === input.sourceCurrency && p.toCurrencyCode === input.destinationCurrency);
  if (!pair) return null;

  const rateRes = await fetcher("https://sendgateway.myflutterwave.com/v3/integration-service/currencyrate/get-exchange-rate", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json", XTenantId: "Send" },
    body: JSON.stringify({ fromCurrency: input.sourceCurrency, toCurrency: input.destinationCurrency, amount: input.amount }),
  });
  if (!rateRes.ok) return null;
  const parsed = flwRateShape.safeParse(await rateRes.json());
  if (!parsed.success) return null;
  const d = parsed.data.data;
  if (d.fromCurrency !== input.sourceCurrency || d.toCurrency !== input.destinationCurrency
    || Math.abs(d.fromAmount - input.amount) > 0.011 || (d.minAmount != null && input.amount < d.minAmount)) return null;
  const expected = input.amount * d.rate;
  if (Math.abs(d.toAmount - expected) > Math.max(1, d.toAmount * 0.005)) return null;

  const hasFeeArray = Array.isArray(pair.fees);
  const flatFees = hasFeeArray ? pair.fees!.filter((f) => (f.feetype ?? "").toLowerCase() === "flat") : [];
  const feeAmount = hasFeeArray && flatFees.length === pair.fees!.length
    ? Math.round(flatFees.reduce((sum, f) => sum + f.fee, 0) * 100) / 100
    : null;
  const recipientAmount = normalizeFeeOnTopPayout(d.toAmount, input.amount, feeAmount, d.rate);
  if (!recipientAmount) return null;
  const time = observationTime(parsed.data.servertime, now, 600_000);
  if (!time) return null;
  const { observed, expiresAt } = time;
  return {
    ...publicPrice(observed),
    expiresAt,
    providerSlug: "flutterwave",
    providerName: "Send by Flutterwave",
    senderCountry: origin,
    product: { id: `flutterwave-send:${origin.toLowerCase()}-${destCountry.toLowerCase()}`, label: "Send by Flutterwave · online transfer" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate: d.rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Minutes",
    source: { label: "Send by Flutterwave public rate API", url: "https://send.flutterwave.com/" },
    missing: feeAmount === null
      ? ["Send by Flutterwave corridor transfer fee and payment-method processing fee (card vs bank transfer) confirmed at checkout."]
      : ["Payment-method processing fee (card vs bank transfer) confirmed at checkout."],
    notes: [
      `Read directly from Send by Flutterwave’s public rate engine for ${origin} → ${destCountry} (${input.sourceCurrency} → ${input.destinationCurrency}).`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      "Confirm funding method (bank transfer, Apple Pay, debit/credit card) and payout delivery option in the Send App.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* SingX (verified live HTTP 200 SG/AU/HK personal & business API 2026-11-29) */
/* -------------------------------------------------------------------------- */

const SINGX_ORIGINS: Record<string, { currency: string; site: string }> = {
  SG: { currency: "SGD", site: "https://www.singx.co/" },
  AU: { currency: "AUD", site: "https://www.singx.co/au" },
  HK: { currency: "HKD", site: "https://www.singx.co/hk" },
};
const SINGX_TARGETS = new Set([
  "INR", "PKR", "BDT", "LKR", "NPR", "PHP", "MYR", "IDR", "VND", "THB", "CNY", "KRW", "JPY", "TWD",
  "USD", "GBP", "EUR", "AUD", "SGD", "HKD", "CAD", "NZD", "CHF", "DKK", "NOK", "SEK", "PLN",
  "AED", "SAR", "BHD", "OMR", "QAR", "NGN", "KES", "GHS", "ZAR", "RWF", "UGX", "TZS", "ETB", "EGP",
  "MXN", "BRL", "COP", "PEN", "TRY", "ILS",
]);
const singxResponseShape = z.object({
  exchangeRate: z.number().finite().positive(),
  singxFee: z.number().finite().nonnegative(),
  totalPayable: z.number().finite().positive(),
  sendAmount: z.number().finite().positive().optional(),
  receiveAmount: z.number().finite().positive().optional(),
  errors: z.array(z.unknown()).optional(),
});

/**
 * SingX live public calculator API across Singapore (SGD), Australia (AUD) and
 * Hong Kong (HKD) origins for both personal and business transfers. Verified
 * live HTTP 200 on 2026-11-29.
 */
export async function singxPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  if (!SINGX_TARGETS.has(input.destinationCurrency) || input.sourceCurrency === input.destinationCurrency) return null;
  const originEntries = Object.entries(SINGX_ORIGINS).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const originEntry = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length === 1 ? originEntries[0] : undefined;
  if (!originEntry) return null;
  const [origin, cfg] = originEntry;
  const isBusiness = context.profile !== "personal" || context.purpose !== "personal";

  const response = await fetcher(`https://api.singx.co/central/landing/fx/${origin}/exchange`, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      fromCurrency: input.sourceCurrency,
      toCurrency: input.destinationCurrency,
      amount: input.amount,
      type: "Send",
      swift: false,
      cashPickup: false,
      wallet: false,
      business: isBusiness,
    }),
  });
  if (!response.ok) return null;
  const parsed = singxResponseShape.safeParse(await response.json());
  if (!parsed.success || (parsed.data.errors && parsed.data.errors.length > 0)) return null;
  const d = parsed.data;
  if (Math.abs(d.totalPayable - (input.amount + d.singxFee)) > 0.05) return null;
  const rawRecipient = d.receiveAmount ?? Math.round(input.amount * d.exchangeRate * 100) / 100;
  if (!(rawRecipient > 0) || Math.abs(rawRecipient - input.amount * d.exchangeRate) > Math.max(1, rawRecipient * 0.005)) return null;
  const feeAmount = Math.round(d.singxFee * 100) / 100;
  const recipientAmount = normalizeFeeOnTopPayout(rawRecipient, input.amount, feeAmount, d.exchangeRate);
  if (!recipientAmount) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "singx",
    providerName: isBusiness ? "SingX Business" : "SingX",
    senderCountry: origin,
    fundingLabel: "Bank transfer",
    product: { id: `singx:${origin.toLowerCase()}-${isBusiness ? "business" : "personal"}`, label: isBusiness ? "SingX Business · bank transfer" : "SingX · bank transfer" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate: d.exchangeRate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Same day to 1 business day",
    source: { label: "SingX public exchange API", url: cfg.site },
    missing: ["Final account eligibility and any receiving-bank charges."],
    notes: [
      `Read directly from SingX’s live ${origin} ${isBusiness ? "business" : "personal"} calculator (transfer fee ${input.sourceCurrency} ${d.singxFee.toFixed(2)} added on top of ${input.amount} ${input.sourceCurrency}, total payable ${d.totalPayable.toFixed(2)} ${input.sourceCurrency}).`,
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* PandaRemit (verified live HTTP 200 public FX rate API on 2026-11-29)       */
/* -------------------------------------------------------------------------- */

const PANDAREMIT_ORIGINS: Record<string, string> = {
  US: "USD", GB: "GBP", AU: "AUD", SG: "SGD", HK: "HKD", CA: "CAD", JP: "JPY", NZ: "NZD", AE: "AED",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR", GR: "EUR",
  CY: "EUR", EE: "EUR", HR: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", SI: "EUR", SK: "EUR",
};
const PANDAREMIT_TARGETS = new Set([
  "CNY", "INR", "PKR", "PHP", "BDT", "NPR", "LKR", "VND", "IDR", "THB", "MYR", "KRW",
  "GHS", "MXN", "BRL", "USD", "GBP", "EUR", "AUD", "CAD", "SGD", "HKD", "JPY",
  // Verified live HTTP 200 on prod.pandaremit.com/pricing/rate (2026-12-06 & 2026-12-19)
  "AED", "NZD", "TRY", "EGP", "COP", "PEN", "TWD", "DOP", "GTQ", "MAD", "UYU",
]);
const pandaRateShape = z.object({
  code: z.number(),
  suc: z.boolean().optional(),
  model: z.object({
    code: z.string().length(3),
    target: z.string().length(3),
    pandaRate: tgNumber.optional(),
    huiOut: tgNumber.optional(),
    huiIn: tgNumber.optional(),
    batchId: z.string().optional(),
  }),
});

/**
 * PandaRemit live public FX rate API across 10 sending currencies and 23
 * destination currencies (verified HTTP 200 on 2026-11-29). Returns PandaRemit's
 * live exchange rate without fabricating corridor-specific transfer fees.
 */
export async function pandaRemitPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service", "card"].includes(context.paymentMethod))) return null;
  if (!PANDAREMIT_TARGETS.has(input.destinationCurrency) || input.sourceCurrency === input.destinationCurrency) return null;
  const originEntries = Object.entries(PANDAREMIT_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const originEntry = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length > 0
      ? originEntries.find(([code]) => code === "DE") ?? originEntries[0]
      : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const response = await fetcher(`https://prod.pandaremit.com/pricing/rate/${input.sourceCurrency}/${input.destinationCurrency}`, {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  const parsed = pandaRateShape.safeParse(await response.json());
  if (!parsed.success || parsed.data.code !== 0) return null;
  const m = parsed.data.model;
  const rate = m.pandaRate ?? m.huiOut;
  if (m.code !== input.sourceCurrency || m.target !== input.destinationCurrency || !rate || !(rate > 0)) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "pandaremit",
    providerName: "PandaRemit",
    senderCountry: origin,
    fundingLabel: "Bank or card",
    product: { id: `pandaremit:${origin.toLowerCase()}-live-fx`, label: "PandaRemit · live FX rate" },
    recipientAmount: Math.round(input.amount * rate * 100) / 100,
    feeAmount: null,
    feeCurrency: input.sourceCurrency,
    feeBreakdown: "Typically 1.99–3.99 fee (first transfer often free)",
    rate,
    paymentMethods: ["local_bank", "card", "transfer_service"],
    delivery: "Minutes to 1 business day",
    source: { label: "PandaRemit live rate feed", url: "https://www.pandaremit.com/en/" },
    missing: ["PandaRemit per-transfer fee (typically 1.99–3.99 in source currency; first transfer often waived)."],
    notes: [
      `Read directly from PandaRemit’s live FX pricing API for ${input.sourceCurrency} → ${input.destinationCurrency} (batch ${m.batchId ?? "live"}).`,
      "Exchange rate only; confirm the exact corridor transfer fee and any first-transfer waiver in PandaRemit.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* KoronaPay (verified live HTTP 200 public tariffs API on 2026-11-29)        */
/* -------------------------------------------------------------------------- */

const KORONAPAY_ORIGINS: Record<string, { iso3: string; currency: string; numCode: string }> = {
  GB: { iso3: "GBR", currency: "GBP", numCode: "826" },
  DE: { iso3: "DEU", currency: "EUR", numCode: "978" },
  FR: { iso3: "FRA", currency: "EUR", numCode: "978" },
  ES: { iso3: "ESP", currency: "EUR", numCode: "978" },
  IT: { iso3: "ITA", currency: "EUR", numCode: "978" },
  NL: { iso3: "NLD", currency: "EUR", numCode: "978" },
  AT: { iso3: "AUT", currency: "EUR", numCode: "978" },
  BE: { iso3: "BEL", currency: "EUR", numCode: "978" },
  FI: { iso3: "FIN", currency: "EUR", numCode: "978" },
  IE: { iso3: "IRL", currency: "EUR", numCode: "978" },
  PT: { iso3: "PRT", currency: "EUR", numCode: "978" },
  GR: { iso3: "GRC", currency: "EUR", numCode: "978" },
  CY: { iso3: "CYP", currency: "EUR", numCode: "978" },
  LT: { iso3: "LTU", currency: "EUR", numCode: "978" },
  LV: { iso3: "LVA", currency: "EUR", numCode: "978" },
  EE: { iso3: "EST", currency: "EUR", numCode: "978" },
  SK: { iso3: "SVK", currency: "EUR", numCode: "978" },
  SI: { iso3: "SVN", currency: "EUR", numCode: "978" },
  PL: { iso3: "POL", currency: "PLN", numCode: "985" },
  CZ: { iso3: "CZE", currency: "CZK", numCode: "203" },
  SE: { iso3: "SWE", currency: "SEK", numCode: "752" },
  NO: { iso3: "NOR", currency: "NOK", numCode: "578" },
  DK: { iso3: "DNK", currency: "DKK", numCode: "208" },
};
const KORONAPAY_TARGETS: Record<string, { iso3: string; currency: string; numCode: string; methods: ("card" | "cash")[] }> = {
  TR: { iso3: "TUR", currency: "TRY", numCode: "949", methods: ["card", "cash"] },
  GE: { iso3: "GEO", currency: "GEL", numCode: "981", methods: ["card", "cash"] },
  AZ: { iso3: "AZE", currency: "AZN", numCode: "944", methods: ["cash", "card"] },
  KZ: { iso3: "KAZ", currency: "KZT", numCode: "398", methods: ["card", "cash"] },
  MD: { iso3: "MDA", currency: "MDL", numCode: "498", methods: ["card", "cash"] },
  AM: { iso3: "ARM", currency: "AMD", numCode: "051", methods: ["card", "cash"] },
  TJ: { iso3: "TJK", currency: "TJS", numCode: "972", methods: ["card", "cash"] },
  PH: { iso3: "PHL", currency: "PHP", numCode: "608", methods: ["card", "cash"] },
  VN: { iso3: "VNM", currency: "VND", numCode: "704", methods: ["card", "cash"] },
  MY: { iso3: "MYS", currency: "MYR", numCode: "458", methods: ["card", "cash"] },
  PL: { iso3: "POL", currency: "PLN", numCode: "985", methods: ["card", "cash"] },
  CY: { iso3: "CYP", currency: "EUR", numCode: "978", methods: ["cash"] },
  CZ: { iso3: "CZE", currency: "CZK", numCode: "203", methods: ["card"] },
  IL: { iso3: "ISR", currency: "ILS", numCode: "376", methods: ["card"] },
};
const koronaTariffShape = z.array(z.object({
  sendingCurrency: z.object({ code: z.string().length(3) }),
  receivingCurrency: z.object({ code: z.string().length(3) }),
  sendingAmount: z.number().finite().positive(),
  sendingAmountWithoutCommission: z.number().finite().positive(),
  sendingCommission: z.number().finite().nonnegative(),
  receivingAmount: z.number().finite().positive(),
  exchangeRate: z.number().finite().positive().optional(),
}));

/**
 * KoronaPay live public tariffs API across 23 UK/European/Nordic origins ->
 * Turkey, Georgia, Azerbaijan, Kazakhstan, Moldova, Armenia, Tajikistan,
 * Philippines, Vietnam, Malaysia and Poland. Verified HTTP 200 on 2026-11-29.
 */
export async function koronaPayPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["card", "transfer_service"].includes(context.paymentMethod))) return null;
  const originEntries = Object.entries(KORONAPAY_ORIGINS).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originEntries.length > 1;
  const originEntry = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length === 1
      ? originEntries[0]
      : representativeEuOrigin
        ? originEntries.find(([code]) => code === "DE") ?? originEntries[0]
        : undefined;
  if (!originEntry) return null;
  const [origin, oCfg] = originEntry;

  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const targetMatches = Object.entries(KORONAPAY_TARGETS).filter(([, cfg]) => cfg.currency === input.destinationCurrency);
  const targetEntry = wantedDest
    ? targetMatches.find(([code]) => code === wantedDest)
    : targetMatches.length === 1 ? targetMatches[0] : undefined;
  if (!targetEntry || targetEntry[0] === origin) return null;
  const [destCountry, tCfg] = targetEntry;

  const sourceScale = 10 ** revolutMinorUnitDecimals(input.sourceCurrency);
  const targetScale = 10 ** revolutMinorUnitDecimals(input.destinationCurrency);
  const minorAmount = Math.round(input.amount * sourceScale);
  if (!(minorAmount > 0)) return null;

  for (const method of tCfg.methods) {
    const params = new URLSearchParams({
      sendingCountryId: oCfg.iso3,
      sendingCurrencyId: oCfg.numCode,
      receivingCountryId: tCfg.iso3,
      receivingCurrencyId: tCfg.numCode,
      paymentMethod: "debitCard",
      sendingAmount: String(minorAmount),
      receivingMethod: method,
      paidNotificationEnabled: "false",
    });
    const response = await fetcher(`https://koronapay.com/transfers/online/api/transfers/tariffs?${params}`, {
      redirect: "error",
      signal: AbortSignal.timeout(4_500),
      cache: "no-store",
      headers: { Accept: "*/*" },
    }).catch(() => null);
    if (!response?.ok) continue;
    const parsed = koronaTariffShape.safeParse(await response.json().catch(() => null));
    if (!parsed.success || !parsed.data.length) continue;
    const t = parsed.data[0]!;
    if (t.sendingCurrency.code !== input.sourceCurrency || t.receivingCurrency.code !== input.destinationCurrency) continue;
    const sendMajor = t.sendingAmount / sourceScale;
    const netSendMajor = t.sendingAmountWithoutCommission / sourceScale;
    const feeMajor = Math.round((t.sendingCommission / sourceScale) * 100) / 100;
    const recvMajor = Math.round((t.receivingAmount / targetScale) * 100) / 100;
    if (Math.abs(sendMajor - input.amount) > 0.05 || !(recvMajor > 0) || !(netSendMajor > 0)) continue;
    const effectiveRate = recvMajor / netSendMajor;
    // Cross-check against KoronaPay's reported exchangeRate (direct or inverse) to guard against minor-unit scaling mismatches.
    if (t.exchangeRate && t.exchangeRate > 0) {
      const directErr = Math.abs(effectiveRate / t.exchangeRate - 1);
      const inverseErr = Math.abs(effectiveRate * t.exchangeRate - 1);
      if (directErr > 0.03 && inverseErr > 0.03) continue;
    }
    const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
    const payoutLabel = method === "card" ? "Card deposit" : "Cash pickup";
    return {
      ...publicPrice(now),
      expiresAt,
      providerSlug: "koronapay",
      providerName: "KoronaPay",
      observedMethods: { payIn: "Debit card", payOut: method === "card" ? "Card" : "Cash pickup" },
      senderCountry: origin,
      fundingLabel: "Debit card",
      product: { id: `koronapay:${origin.toLowerCase()}-${destCountry.toLowerCase()}-${method}`, label: `KoronaPay · ${payoutLabel}` },
      recipientAmount: recvMajor,
      feeAmount: feeMajor,
      feeCurrency: input.sourceCurrency,
      rate: effectiveRate,
      paymentMethods: ["card", "transfer_service"],
      delivery: "Instant to minutes",
      source: { label: "KoronaPay live tariffs API", url: "https://koronapay.com/transfers/europe/en/" },
      missing: ["Confirm card-issuer charges and exact recipient payout method in KoronaPay."],
      notes: [
        `Read directly from KoronaPay’s live European tariffs API for ${origin} → ${destCountry} (${payoutLabel}, fee ${input.sourceCurrency} ${feeMajor.toFixed(2)} deducted from ${input.amount} ${input.sourceCurrency}).`,
        ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ],
    };
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Kambista (verified live HTTP 200 Peru USD<->PEN calculator on 2026-11-29)   */
/* -------------------------------------------------------------------------- */

const kambistaShape = z.object({
  rate: z.number().finite().positive(),
  exchange: z.number().finite().positive(),
  data: z.object({ operate: z.boolean().optional() }).optional(),
});

/**
 * Kambista live public calculator API for Peru USD <-> PEN (personal & business).
 * Verified live HTTP 200 on 2026-11-29.
 */
export async function kambistaPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const pairOk = (input.sourceCurrency === "USD" && input.destinationCurrency === "PEN")
    || (input.sourceCurrency === "PEN" && input.destinationCurrency === "USD");
  if (!pairOk) return null;
  if (context.country !== "PE" && input.destinationCountry !== "PE") return null;
  if (input.destinationCountry && input.destinationCurrency === "PEN" && input.destinationCountry !== "PE") return null;

  const params = new URLSearchParams({
    originCurrency: input.sourceCurrency,
    destinationCurrency: input.destinationCurrency,
    amount: String(input.amount),
    active: "S",
  });
  const response = await fetcher(`https://api.kambista.com/v1/exchange/calculates?${params}`, {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  const parsed = kambistaShape.safeParse(await response.json());
  if (!parsed.success || parsed.data.data?.operate === false) return null;
  const { exchange, rate: quotedRate } = parsed.data;
  const effectiveRate = input.sourceCurrency === "USD" ? quotedRate : 1 / quotedRate;
  if (Math.abs(exchange - input.amount * effectiveRate) > Math.max(1, exchange * 0.01)) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "kambista",
    providerName: "Kambista",
    senderCountry: "PE",
    fundingLabel: "Local bank transfer (Peru)",
    product: { id: `kambista:${input.sourceCurrency.toLowerCase()}-${input.destinationCurrency.toLowerCase()}`, label: "Kambista · Peru bank FX" },
    recipientAmount: Math.round(exchange * 100) / 100,
    feeAmount: 0,
    feeCurrency: input.sourceCurrency,
    rate: effectiveRate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "15–25 minutes (BCP/Interbank)",
    source: { label: "Kambista live exchange API", url: "https://kambista.com/" },
    missing: ["Requires Peruvian bank accounts (BCP, Interbank, BBVA, Scotiabank or BanBif); interbank transfers outside BCP/Interbank may carry bank fees."],
    notes: [
      `Read directly from Kambista’s live Peru exchange API for ${input.amount} ${input.sourceCurrency} → ${input.destinationCurrency}.`,
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Paysend (verified live HTTP 200 global calculator API on 2026-12-06)       */
/* -------------------------------------------------------------------------- */

const PAYSEND_ORIGINS: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  GR: "EUR", LU: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
  PL: "PLN", SE: "SEK", NO: "NOK", DK: "DKK", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN", TR: "TRY", KZ: "KZT",
};
const PAYSEND_TARGETS: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SG: "SGD", HK: "HKD", JP: "JPY", KR: "KRW",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", IL: "ILS", TR: "TRY",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  GR: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
  PL: "PLN", SE: "SEK", NO: "NOK", DK: "DKK", CZ: "CZK", HU: "HUF", RO: "RON", UA: "UAH", GE: "GEL", MD: "MDL",
  KZ: "KZT", UZ: "UZS", AM: "AMD", AZ: "AZN",
  IN: "INR", PK: "PKR", BD: "BDT", NP: "NPR", LK: "LKR", PH: "PHP", VN: "VND", ID: "IDR", TH: "THB", MY: "MYR", CN: "CNY", TW: "TWD",
  MX: "MXN", BR: "BRL", CO: "COP", PE: "PEN", CL: "CLP", AR: "ARS", DO: "DOP", GT: "GTQ",
  NG: "NGN", KE: "KES", GH: "GHS", ZA: "ZAR", EG: "EGP", MA: "MAD",
  // Expanded weak/emerging destinations verified live HTTP 200 + strict math check on paysend.com/api/calculator (2026-12-19)
  DZ: "DZD", BW: "BWP", CD: "CDF", MW: "MWK", MZ: "MZN", ET: "ETB", ZM: "ZMW", TN: "TND",
  CI: "XOF", SN: "XOF", CM: "XAF", TZ: "TZS", UG: "UGX", RW: "RWF",
  AL: "ALL", RS: "RSD", KH: "KHR", JM: "JMD", BO: "BOB", PY: "PYG", UY: "UYU", CR: "CRC", HN: "HNL", PA: "PAB",
  LU: "EUR",
};
const paysendTariffRule = z.object({
  percent: z.number().finite().nonnegative().nullish(),
  fix: z.number().finite().nonnegative().nullish(),
  minAmount: z.number().finite().nonnegative().nullish(),
  maxAmount: z.number().finite().positive().nullish(),
});
const paysendTxShape = z.object({
  amountToBeDebited: tgNumber,
  amountToBeCredited: tgNumber,
  currencyToBeDebited: z.string().length(3),
  currencyToBeCredited: z.string().length(3),
  conversionRate: tgNumber,
  commissionAmount: tgNumber,
  commissionCurrency: z.string().length(3).optional(),
  bonusSpecialCommission: tgNumber.nullish(),
  bonusSpecialRate: z.boolean().nullish(),
  appliedTariffFrom: z.array(paysendTariffRule).nullish(),
  appliedTariffTo: z.array(paysendTariffRule).nullish(),
});
const paysendCalcShape = z.object({
  _extra: z.object({
    calculator: z.object({
      transaction: paysendTxShape.optional(),
      error: z.unknown().nullish(),
    }).optional(),
  }).optional(),
  calculator: z.object({
    transaction: paysendTxShape.optional(),
    error: z.unknown().nullish(),
  }).optional(),
});

/**
 * Paysend live public calculator API across 36 US/UK/EU/CA/AU/NZ/CH origins ->
 * 70+ global destinations (verified live HTTP 200 across US->AE, GB->AU, DE->JP,
 * CA->DE, CH->US, AU->GB, US->MX, GB->AE on 2026-12-06).
 */
export async function paysendPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || (context.paymentMethod && !["local_bank", "card", "transfer_service"].includes(context.paymentMethod))) return null;
  const originMatches = Object.entries(PAYSEND_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originMatches.length > 1;
  const originEntry = context.direction === "send"
    ? originMatches.find(([code]) => code === context.country)
    : originMatches.length === 1
      ? originMatches[0]
      : representativeEuOrigin
        ? originMatches.find(([code]) => code === "DE") ?? originMatches[0]
        : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const targetMatches = Object.entries(PAYSEND_TARGETS).filter(([, ccy]) => ccy === input.destinationCurrency);
  const targetEntry = wantedDest
    ? targetMatches.find(([code]) => code === wantedDest)
    : targetMatches.length === 1 ? targetMatches[0] : undefined;
  if (!targetEntry || targetEntry[0] === origin) return null;
  const [destCountry] = targetEntry;

  const params = new URLSearchParams({
    language: "en",
    country: origin.toLowerCase(),
    operation: "send",
    amount: String(input.amount),
    sourceCountry: origin.toLowerCase(),
    sourceCurrency: input.sourceCurrency.toLowerCase(),
    targetCountry: destCountry.toLowerCase(),
    targetCurrency: input.destinationCurrency.toLowerCase(),
  });
  const response = await fetcher(`https://paysend.com/api/calculator?${params}`, {
    redirect: "error",
    signal: AbortSignal.timeout(7_000),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return null;
  const parsed = paysendCalcShape.safeParse(await response.json());
  if (!parsed.success) return null;
  const calc = parsed.data._extra?.calculator ?? parsed.data.calculator;
  const tx = calc?.transaction;
  if (!tx || calc?.error) return null;

  // Paysend falls back to a default GBP->CNY corridor for unsupported origins; reject any currency mismatch.
  if (tx.currencyToBeDebited.toUpperCase() !== input.sourceCurrency
    || tx.currencyToBeCredited.toUpperCase() !== input.destinationCurrency) return null;
  if (tx.commissionCurrency && tx.commissionCurrency.toUpperCase() !== input.sourceCurrency) return null;
  if (!(tx.conversionRate > 0) || !(tx.amountToBeDebited > 0) || !(tx.amountToBeCredited > 0)) return null;

  const regularFee = Math.round(tx.commissionAmount * 100) / 100;
  const hasFeePromo = tx.bonusSpecialCommission != null && tx.bonusSpecialCommission >= 0 && tx.bonusSpecialCommission < regularFee;
  const appliedFee = hasFeePromo ? Math.round(tx.bonusSpecialCommission! * 100) / 100 : regularFee;

  let recipientAmount: number | null = null;
  let finalFee = appliedFee;
  const exactAmount = Math.abs(tx.amountToBeDebited - input.amount) < 0.005;
  if (exactAmount) {
    const expectedFeeInside = (tx.amountToBeDebited - appliedFee) * tx.conversionRate;
    const expectedFeeOnTop = tx.amountToBeDebited * tx.conversionRate;
    const tol = Math.max(tx.amountToBeCredited * 0.01, 1);
    if (Math.abs(tx.amountToBeCredited - expectedFeeInside) > tol && Math.abs(tx.amountToBeCredited - expectedFeeOnTop) > tol) {
      return null;
    }
    recipientAmount = normalizeFeeOnTopPayout(tx.amountToBeCredited, input.amount, appliedFee, tx.conversionRate);
  } else {
    // Some Paysend corridors return a fixed preview amount alongside an explicit tariff rule; only rescale when the rule matches verbatim.
    const rule = tx.appliedTariffFrom?.[0] ?? tx.appliedTariffTo?.[0];
    if (!rule) return null;
    if ((rule.minAmount != null && input.amount < rule.minAmount) || (rule.maxAmount != null && input.amount > rule.maxAmount)) return null;
    const pct = rule.percent ?? 0;
    const fix = rule.fix ?? 0;
    const previewExpectedFee = Math.round((tx.amountToBeDebited * (pct / 100) + fix) * 100) / 100;
    if (Math.abs(previewExpectedFee - regularFee) > 0.05) return null;
    finalFee = hasFeePromo ? appliedFee : Math.round((input.amount * (pct / 100) + fix) * 100) / 100;
    recipientAmount = feeDeductedPayout(input.amount, finalFee, tx.conversionRate);
  }
  if (!recipientAmount) return null;

  const isPromo = hasFeePromo || Boolean(tx.bonusSpecialRate);
  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "paysend",
    ...(!exactAmount ? { costComplete: false } : {}),
    providerName: "Paysend",
    senderCountry: origin,
    fundingLabel: "Card or bank transfer",
    product: { id: `paysend:${origin.toLowerCase()}-${destCountry.toLowerCase()}`, label: isPromo ? "Paysend · intro transfer quote" : "Paysend · international transfer" },
    recipientAmount,
    feeAmount: finalFee,
    feeCurrency: input.sourceCurrency,
    rate: tx.conversionRate,
    paymentMethods: ["local_bank", "card", "transfer_service"],
    delivery: "Minutes to 1–3 business days",
    source: { label: "Paysend public calculator", url: "https://paysend.com/" },
    ...(isPromo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: "Card or bank", payoutMethod: "Card or bank deposit", displayUntil: expiresAt,
      standardRate: tx.bonusSpecialRate ? null : tx.conversionRate, standardFee: exactAmount ? regularFee : null,
    } } : {}),
    ...(!exactAmount ? { missing: ["The calculator returned a different transfer amount."] } : {}),
    notes: [
      "Confirm the payout method and account limits in Paysend.",
      `Read directly from Paysend’s live calculator API for ${origin} (${input.sourceCurrency}) → ${destCountry} (${input.destinationCurrency}).`,
      ...(!exactAmount ? ["Estimated from the provider’s preview rate and tariff for a different transfer amount. Confirm this amount with Paysend."] : []),
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      ...(hasFeePromo ? [`Includes Paysend’s promotional ${input.sourceCurrency} ${finalFee.toFixed(2)} transfer fee (regular fee shown is ${input.sourceCurrency} ${regularFee.toFixed(2)}).`] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* MoneyMatch (verified live HTTP 200 Malaysia MYR -> global API 2026-12-06)   */
/* -------------------------------------------------------------------------- */

const MONEYMATCH_TARGETS = new Set([
  "USD", "AED", "JPY", "SGD", "GBP", "EUR", "AUD", "NZD", "CAD", "CHF", "HKD",
  "INR", "PHP", "IDR", "THB", "VND", "CNY", "KRW", "PKR", "BDT", "NPR", "LKR",
  "SAR", "QAR", "KWD", "BHD", "OMR", "ZAR", "TRY", "PLN", "SEK", "NOK", "DKK", "TWD",
  // Expanded destinations verified live HTTP 200 on transfer.moneymatch.co/utility/rate & /fees (2026-12-19)
  "BGN", "CZK", "GHS", "HUF", "KES", "KHR", "UGX", "UZS",
]);

/**
 * MoneyMatch live public Malaysia (MYR) exchange rate + fee API across 34+ global
 * payout currencies for both personal and business bank transfers. Verified live
 * HTTP 200 across MYR -> USD, AED, JPY, SGD, GBP, EUR, AUD, INR on 2026-12-06.
 */
export async function moneyMatchPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || input.sourceCurrency !== "MYR" || input.destinationCurrency === "MYR") return null;
  if (context.direction === "send" && context.country !== "MY") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  if (!MONEYMATCH_TARGETS.has(input.destinationCurrency)) return null;

  const headers = {
    Accept: "application/json",
    Referer: "https://transfer.moneymatch.co/",
    Origin: "https://transfer.moneymatch.co",
    "X-Requested-With": "XMLHttpRequest",
  };
  const [rateRes, feeRes] = await Promise.all([
    fetcher(`https://transfer.moneymatch.co/utility/rate/MYR/${input.destinationCurrency}`, {
      redirect: "error", signal: AbortSignal.timeout(4_500), cache: "no-store", headers,
    }),
    fetcher(`https://transfer.moneymatch.co/fees?from=MYR&to=${input.destinationCurrency}`, {
      redirect: "error", signal: AbortSignal.timeout(4_500), cache: "no-store", headers,
    }),
  ]);
  if (!rateRes.ok || !feeRes.ok) return null;
  const rate = Number((await rateRes.text()).trim());
  const feeText = (await feeRes.text()).trim();
  if (!feeText) return null;
  const fee = Number(feeText);
  if (!Number.isFinite(rate) || !(rate > 0) || !Number.isFinite(fee) || fee < 0 || fee >= input.amount) return null;

  const feeAmount = Math.round(fee * 100) / 100;
  const recipientAmount = feeDeductedPayout(input.amount, feeAmount, rate);
  if (!recipientAmount) return null;

  const isBusiness = context.profile !== "personal" || context.purpose !== "personal";
  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "moneymatch",
    providerName: isBusiness ? "MoneyMatch Business" : "MoneyMatch",
    senderCountry: "MY",
    fundingLabel: "FPX / Bank transfer",
    product: { id: `moneymatch:my-${isBusiness ? "business" : "personal"}`, label: isBusiness ? "MoneyMatch Business · MYR transfer" : "MoneyMatch · MYR bank transfer" },
    recipientAmount,
    feeAmount,
    feeCurrency: "MYR",
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Same day to 2 business days",
    source: { label: "MoneyMatch live rate & fee API", url: "https://transfer.moneymatch.co/" },
    missing: ["Confirm account verification and any receiving-bank intermediary charges."],
    notes: [
      `Read directly from MoneyMatch’s live Malaysia FX API (1 MYR = ${rate} ${input.destinationCurrency}, MYR ${feeAmount.toFixed(2)} transfer fee).`,
      "Net payout reflects MoneyMatch’s MYR transfer fee deducted from the total MYR budget for apples-to-apples comparison.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Smiles Mobile Remittance Japan (verified live HTTP 200 JPY table 2026-12-06)*/
/* -------------------------------------------------------------------------- */

const SMILES_JP_TARGETS: Record<string, string> = {
  PH: "PHP", US: "USD", NP: "NPR", VN: "VND", ID: "IDR", IN: "INR", BD: "BDT",
};

async function loadSmilesJapanRates(fetcher: typeof fetch): Promise<Map<string, number> | null> {
  const res = await fetcher("https://www.smileswallet.com/japan/exchange-rates/", {
    redirect: "error", signal: AbortSignal.timeout(4_500), cache: "no-store", headers: { Accept: "text/html" },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const rates = new Map<string, number>();
  for (const match of html.matchAll(/href=['"]https:\/\/www\.smileswallet\.com\/japan\/exchange-rates\/jpy-to-([a-z]{3})\/['"][^>]*class=['"]exchange_rate['"][^>]*>\s*([\d,.]+)\s*([A-Z]{3})\s*<\/a>/gi)) {
    const slugCcy = match[1]!.toUpperCase();
    const rate = Number(match[2]!.replaceAll(",", ""));
    const labelCcy = match[3]!.toUpperCase();
    if (slugCcy === labelCcy && Number.isFinite(rate) && rate > 0) {
      rates.set(slugCcy, rate);
    }
  }
  return rates.size ? rates : null;
}

/**
 * Smiles Mobile Remittance live Japan outbound JPY exchange-rate table
 * (JPY -> PHP, USD, NPR, VND, IDR, INR, BDT). Verified live HTTP 200 on 2026-12-06.
 * Returns the live exchange rate without fabricating corridor-tiered fees.
 */
export async function smilesRemitPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency !== "JPY") return null;
  if (context.direction === "send" && context.country !== "JP") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  const targetMatch = Object.entries(SMILES_JP_TARGETS).find(([, ccy]) => ccy === input.destinationCurrency);
  if (!targetMatch) return null;
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  if (wantedDest && wantedDest !== targetMatch[0]) return null;

  const rates = await (cache ? shared("smiles:jp-rates", 30_000, () => loadSmilesJapanRates(fetcher)) : loadSmilesJapanRates(fetcher)).catch(() => null);
  const rate = rates?.get(input.destinationCurrency);
  if (!rate || !(rate > 0)) return null;
  const recipientAmount = Math.round(input.amount * rate * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "smiles-remit",
    providerName: "Smiles Mobile Remittance",
    senderCountry: "JP",
    fundingLabel: "Smiles wallet / JP ATM or bank",
    product: { id: `smiles-remit:jp-${input.destinationCurrency.toLowerCase()}`, label: "Smiles Japan · live FX rate" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: "JPY",
    feeBreakdown: "Tiered JPY remittance fee (confirm in Smiles app)",
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Minutes to 1 business day",
    source: { label: "Smiles Japan live exchange rates", url: "https://www.smileswallet.com/japan/exchange-rates/" },
    missing: ["Tiered JPY transfer fee (depends on amount band and payout channel in the Smiles app)."],
    notes: [
      `Read directly from Smiles Mobile Remittance Japan’s live exchange-rate board (1 JPY = ${rate} ${input.destinationCurrency}).`,
      "Exchange rate only; confirm the exact JPY transfer fee band in the Smiles app before sending.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* RemitBee Canada (verified live HTTP 200 CAD -> 159 countries 2026-12-16)   */
/* -------------------------------------------------------------------------- */

const remitbeeCountryShape = z.object({
  iso2: z.string().length(2),
  country_to: z.string().optional(),
  currency_code: z.string().length(3),
  rate: tgNumber,
  special_rate: tgNumber.nullish(),
  special_rate_transfer_amount_limit: tgNumber.nullish(),
});

async function loadRemitbeeCountries(fetcher: typeof fetch, page: string, signal: AbortSignal) {
  const res = await fetcher(page, {
    redirect: "error",
    signal,
    cache: "no-store",
    headers: { Accept: "text/html" },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match?.[1]) return null;
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(match[1]);
  } catch {
    return null;
  }
  const pageProps = (parsedJson as { props?: { pageProps?: { countries?: unknown[]; serverTime?: unknown } } })?.props?.pageProps;
  if (!Array.isArray(pageProps?.countries)) return null;
  const countries: Array<z.infer<typeof remitbeeCountryShape>> = [];
  for (const raw of pageProps.countries) {
    const item = remitbeeCountryShape.safeParse(raw);
    if (item.success && item.data.rate > 0) countries.push(item.data);
  }
  const at = typeof pageProps.serverTime === "string" ? Date.parse(pageProps.serverTime) : NaN;
  if (!countries.length || !Number.isFinite(at)) return null;
  return { countries, at, revalidating: res.headers.get("x-nextjs-cache") === "STALE" };
}

/**
 * RemitBee live public CAD outbound remittance calculator across 159 destination
 * countries via RemitBee's live rate payload + published official EFT / Interac
 * e-Transfer / Bill Payment fee schedule (CAD 0 for CAD 500+, CAD 2.99 below
 * CAD 500, verified on https://www.remitbee.com/our-fees 2026-12-16).
 */
export async function remitbeePublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || input.sourceCurrency !== "CAD" || input.destinationCurrency === "CAD") return null;
  if (context.direction === "send" && context.country !== "CA") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  if (input.amount < 10) return null;

  const isBusiness = context.profile !== "personal" || context.purpose !== "personal";
  const page = isBusiness ? REMITBEE_BUSINESS : "https://www.remitbee.com/send-money/india";
  const load = async () => {
    const signal = AbortSignal.timeout(7_000);
    const first = await loadRemitbeeCountries(fetcher, page, signal);
    // A quiet page may serve an expired snapshot while regenerating in the
    // background. Only re-read that same page once, inside the original
    // timeout. Do not retry a refusal or substitute a consumer rate.
    if (!first?.revalidating || first.at + quoteLifetime > now.getTime()) return first;
    await new Promise(resolve => setTimeout(resolve, 600));
    return signal.aborted ? null : loadRemitbeeCountries(fetcher, page, signal);
  };
  const ttl = (data: Awaited<ReturnType<typeof load>>) => {
    if (!data) return 30_000;
    const remaining = data.at + quoteLifetime - now.getTime();
    return remaining > 0 ? Math.min(30_000, remaining) : 10_000;
  };
  const feed = await (cache ? shared(`remitbee:${page}`, ttl, load) : load()).catch(() => null);
  if (!feed || feed.at > now.getTime() + 60_000 || feed.at + quoteLifetime <= now.getTime()) return null;

  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const currencyMatches = feed.countries.filter((c) => c.currency_code.toUpperCase() === input.destinationCurrency);
  const entry = wantedDest
    ? currencyMatches.find((c) => c.iso2.toUpperCase() === wantedDest)
    : currencyMatches.length === 1
      ? currencyMatches[0]
      : input.destinationCurrency === "EUR"
        ? currencyMatches.find((c) => c.iso2.toUpperCase() === "DE") ?? currencyMatches[0]
        : input.destinationCurrency === "USD"
          ? currencyMatches.find((c) => c.iso2.toUpperCase() === "US")
          : undefined;
  if (!entry || entry.iso2.toUpperCase() === "CA") return null;

  // RemitBee published official fee for Interac e-Transfer, EFT, and Bill Payment: CAD 0 at CAD 500+, CAD 2.99 below CAD 500.
  const feeAmount = input.amount >= 500 ? 0 : 2.99;
  const recipientAmount = feeDeductedPayout(input.amount, feeAmount, entry.rate);
  if (!recipientAmount) return null;

  // Keep the provider's original time and the published tariff classification.
  const ts = feed.at;
  return {
    basis: "published",
    totalCostPct: null,
    observedAt: new Date(ts).toISOString(),
    rateSource: { label: isBusiness ? "RemitBee Business standard rate" : "RemitBee standard rate",
      url: page, observedAt: new Date(ts).toISOString() },
    partial: false,
    expiresAt: new Date(ts + quoteLifetime).toISOString(),
    providerSlug: "remitbee",
    providerName: isBusiness ? "RemitBee Business" : "RemitBee",
    senderCountry: "CA",
    product: { id: `remitbee:ca-${entry.iso2.toLowerCase()}`, label: isBusiness ? "RemitBee Business · CAD bank transfer" : "RemitBee · CAD bank / Interac transfer" },
    recipientAmount,
    feeAmount,
    feeCurrency: "CAD",
    feeBreakdown: feeAmount === 0 ? "CAD 0.00 (free over CAD 500 via Interac e-Transfer / EFT / Bill Payment)" : "CAD 2.99 flat fee under CAD 500 (Interac e-Transfer / EFT / Bill Payment)",
    rate: entry.rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Minutes to 1–2 business days",
    source: { label: "RemitBee published bank funding fees", url: "https://www.remitbee.com/our-fees" },
    notes: [
      `Read directly from RemitBee’s live Canada exchange-rate feed for CAD → ${entry.currency_code} (${entry.iso2}) paired with RemitBee’s published CAD ${feeAmount.toFixed(2)} Interac/EFT/Bill Payment fee.`,
      ...(entry.special_rate && entry.special_rate > entry.rate
        ? [`RemitBee also lists a first-transfer promo rate of ${entry.special_rate}${entry.special_rate_transfer_amount_limit ? ` up to CAD ${entry.special_rate_transfer_amount_limit}` : ""}; standard rate shown for fair comparison.`]
        : []),
      "Debit-card funding carries higher processing fees ($2.99–$6.99 under $500; $8.99+ over $500).",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* InternetowyKantor.pl (verified live HTTP 200 58-pair FX brief 2026-12-16)   */
/* -------------------------------------------------------------------------- */

const IK_COUNTRIES = new Set([
  "PL", "DE", "FR", "ES", "IT", "NL", "BE", "IE", "PT", "AT", "FI", "SE", "DK", "NO",
  "CZ", "HU", "RO", "BG", "HR", "SK", "SI", "LT", "LV", "EE", "LU", "GR", "CY", "MT", "CH", "GB",
]);

const ikBriefShape = z.array(z.object({
  pair: z.string().regex(/^[A-Z]{3}_[A-Z]{3}$/),
  ts: z.string().optional(),
  directExchangeOffers: z.object({
    forexNow: z.number().finite().positive(),
    sellNow: z.number().finite().positive(),
    buyNow: z.number().finite().positive(),
  }),
}));

async function loadInternetowyKantorBrief(fetcher: typeof fetch) {
  const res = await fetcher("https://klient.internetowykantor.pl/api/public/marketBrief", {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const parsed = ikBriefShape.safeParse(await res.json());
  return parsed.success ? parsed.data : null;
}

/**
 * InternetowyKantor.pl (Currency One SA, Poland/EU) live public 58-pair FX feed.
 * Verified live HTTP 200 on 2026-12-16. 0 PLN conversion commission; 0 PLN
 * payout to any Polish bank in PLN and 0 PLN SEPA EUR abroad per
 * https://internetowykantor.pl/jak-to-dziala/oplaty-rozliczenia/.
 * Non-PLN/non-EUR international wire payouts remain marked partial with an
 * explicit SWIFT/SPOT fee note.
 */
export async function internetowyKantorPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  if (input.sourceCurrency === "RUB" || input.destinationCurrency === "RUB") return null;
  if (context.direction === "send") {
    if (!IK_COUNTRIES.has(context.country)) return null;
  } else {
    if (!IK_COUNTRIES.has(context.country) && input.sourceCurrency !== "PLN" && input.destinationCurrency !== "PLN") return null;
  }

  const brief = await (cache ? shared("internetowykantor:market-brief", 30_000, () => loadInternetowyKantorBrief(fetcher)) : loadInternetowyKantorBrief(fetcher)).catch(() => null);
  if (!brief) return null;
  const directKey = `${input.sourceCurrency}_${input.destinationCurrency}`;
  const inverseKey = `${input.destinationCurrency}_${input.sourceCurrency}`;
  const direct = brief.find((item) => item.pair === directKey);
  const inverse = direct ? undefined : brief.find((item) => item.pair === inverseKey);
  if (!direct && !inverse) return null;

  const offer = (direct ?? inverse)!.directExchangeOffers;
  if (offer.buyNow > offer.sellNow) return null;
  const rate = direct ? offer.buyNow : Math.round((1 / offer.sellNow) * 1_000_000) / 1_000_000;
  const recipientAmount = Math.round(input.amount * rate * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  const freeLocalOrSepa = input.destinationCurrency === "PLN" || input.destinationCurrency === "EUR";
  const time = observationTime((direct ?? inverse)!.ts, now);
  if (!time) return null;
  const { observed, expiresAt } = time;

  return {
    ...publicPrice(observed),
    partial: !freeLocalOrSepa,
    expiresAt,
    providerSlug: "internetowykantor",
    providerName: "InternetowyKantor.pl",
    senderCountry: context.direction === "send" ? context.country : "PL",
    fundingLabel: "Bank transfer (Elixir / SEPA)",
    product: {
      id: `internetowykantor:${input.sourceCurrency.toLowerCase()}-${input.destinationCurrency.toLowerCase()}`,
      label: freeLocalOrSepa ? "InternetowyKantor.pl · live FX & 0-fee payout" : "InternetowyKantor.pl · live FX rate",
    },
    recipientAmount,
    feeAmount: freeLocalOrSepa ? 0 : null,
    feeCurrency: input.sourceCurrency,
    feeBreakdown: freeLocalOrSepa
      ? `0 ${input.sourceCurrency} conversion commission + 0 PLN ${input.destinationCurrency === "EUR" ? "EUR SEPA" : "Polish bank"} transfer`
      : "0 PLN conversion commission; SWIFT/SPOT payout fee applies outside partner Polish banks",
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Same day to 1–2 business days",
    source: { label: "InternetowyKantor.pl live market feed", url: "https://internetowykantor.pl/jak-to-dziala/oplaty-rozliczenia/" },
    ...(freeLocalOrSepa
      ? {}
      : { missing: ["International non-SEPA wire payout fee (0 PLN to partner Polish bank accounts; SWIFT/SPOT wire fee applies abroad)."] }),
    notes: [
      `Read directly from InternetowyKantor.pl’s live Currency One feed (${direct ? `buyNow ${offer.buyNow}` : `sellNow ${offer.sellNow}`}, forex mid ${offer.forexNow}).`,
      freeLocalOrSepa
        ? `0 PLN exchange commission and 0 PLN ${input.destinationCurrency === "EUR" ? "EUR SEPA transfer" : "PLN transfer to any Polish bank"} per published fee schedule.`
        : "0 PLN exchange commission; payouts to non-partner or foreign non-SEPA bank accounts incur separate wire fees.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* DCOM Money Express Japan (verified live HTTP 200 JPY -> 19 ccys 2026-12-16)*/
/* -------------------------------------------------------------------------- */

const DCOM_FEE_TIERS: Record<string, Array<{ max: number; fee: number }>> = {
  VND: [{ max: 30_000, fee: 400 }, { max: 250_000, fee: 1_000 }, { max: 1_000_000, fee: 1_750 }],
  IDR: [{ max: 30_000, fee: 400 }, { max: 250_000, fee: 1_000 }, { max: 1_000_000, fee: 1_750 }],
  PHP: [{ max: 10_000, fee: 400 }, { max: 30_000, fee: 700 }, { max: 100_000, fee: 1_000 }, { max: 200_000, fee: 1_300 }, { max: 1_000_000, fee: 1_500 }],
  LKR: [{ max: 50_000, fee: 800 }, { max: 250_000, fee: 1_200 }, { max: 1_000_000, fee: 1_500 }],
  PKR: [{ max: 50_000, fee: 800 }, { max: 250_000, fee: 1_200 }, { max: 1_000_000, fee: 1_500 }],
  INR: [{ max: 50_000, fee: 800 }, { max: 250_000, fee: 1_200 }, { max: 1_000_000, fee: 1_500 }],
  BDT: [{ max: 50_000, fee: 800 }, { max: 500_000, fee: 1_000 }, { max: 1_000_000, fee: 1_400 }],
  THB: [{ max: 30_000, fee: 750 }, { max: 300_000, fee: 1_200 }, { max: 1_000_000, fee: 1_400 }],
  MMK: [{ max: 30_000, fee: 750 }, { max: 300_000, fee: 1_200 }, { max: 1_000_000, fee: 1_400 }],
  KHR: [{ max: 30_000, fee: 800 }, { max: 300_000, fee: 1_400 }, { max: 1_000_000, fee: 1_980 }],
  MYR: [{ max: 30_000, fee: 800 }, { max: 300_000, fee: 1_400 }, { max: 1_000_000, fee: 1_980 }],
  SGD: [{ max: 30_000, fee: 800 }, { max: 300_000, fee: 1_400 }, { max: 1_000_000, fee: 1_980 }],
  AUD: [{ max: 30_000, fee: 800 }, { max: 300_000, fee: 1_400 }, { max: 1_000_000, fee: 1_980 }],
  BRL: [{ max: 30_000, fee: 800 }, { max: 300_000, fee: 1_400 }, { max: 1_000_000, fee: 1_980 }],
  NPR: [{ max: 30_000, fee: 500 }, { max: 150_000, fee: 1_000 }, { max: 1_000_000, fee: 1_500 }],
  KRW: [{ max: 50_000, fee: 500 }, { max: 300_000, fee: 1_000 }, { max: 1_000_000, fee: 1_500 }],
};

const DCOM_RATE_ONLY_CURRENCIES = new Set(["USD", "EUR", "NZD"]);

function dcomServiceFee(destCurrency: string, amountJpy: number): number | null {
  const tiers = DCOM_FEE_TIERS[destCurrency];
  if (!tiers || amountJpy < 1_000 || amountJpy > 1_000_000) return null;
  for (const tier of tiers) {
    if (amountJpy <= tier.max) return tier.fee;
  }
  return null;
}

async function loadDcomJapanRates(fetcher: typeof fetch): Promise<Map<string, number> | null> {
  const res = await fetcher("https://sendmoney.co.jp/en/fx-rate", {
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
    cache: "no-store",
    headers: { Accept: "text/html" },
  });
  if (!res.ok) return null;
  const html = await res.text();
  const rates = new Map<string, number>();
  for (const match of html.matchAll(/<td[^>]*>\s*([A-Z]{3})\s+([\d.,]+)\s*<\/td>\s*<td[^>]*>\s*JPY\s+([\d.,]+)\s*<\/td>/gi)) {
    const ccy = match[1]!.toUpperCase();
    const rate = Number(match[2]!.replaceAll(",", ""));
    const inv = Number(match[3]!.replaceAll(",", ""));
    if (Number.isFinite(rate) && rate > 0 && Number.isFinite(inv) && inv > 0 && Math.abs(rate * inv - 1) < 0.03) {
      rates.set(ccy, rate);
    }
  }
  return rates.size ? rates : null;
}

/**
 * DCOM Money Express (Japan FSA licensed Money Transmitter No. 00001) live JPY
 * exchange rates across 19 currencies from https://sendmoney.co.jp/en/fx-rate
 * paired with verbatim published JPY service fees from https://sendmoney.co.jp/en/fee-rate
 * for 16 documented corridors (VND, IDR, PHP, LKR, PKR, INR, BDT, THB, MMK, KHR,
 * MYR, SGD, AUD, BRL, NPR, KRW). USD/EUR/NZD stay rate-only (`partial: true`).
 */
export async function dcomPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency !== "JPY" || input.destinationCurrency === "JPY") return null;
  if (context.direction === "send" && context.country !== "JP") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  const hasTier = Object.hasOwn(DCOM_FEE_TIERS, input.destinationCurrency);
  if (!hasTier && !DCOM_RATE_ONLY_CURRENCIES.has(input.destinationCurrency)) return null;
  if (input.amount < 1_000 || input.amount > 1_000_000) return null;

  const rates = await (cache ? shared("dcom:jp-rates", 30_000, () => loadDcomJapanRates(fetcher)) : loadDcomJapanRates(fetcher)).catch(() => null);
  const rate = rates?.get(input.destinationCurrency);
  if (!rate || !(rate > 0)) return null;

  const fee = hasTier ? dcomServiceFee(input.destinationCurrency, input.amount) : null;
  const recipientAmount = fee !== null
    ? feeDeductedPayout(input.amount, fee, rate)
    : Math.round(input.amount * rate * 100) / 100;
  if (!recipientAmount) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    partial: fee === null,
    expiresAt,
    providerSlug: "dcom",
    providerName: "DCOM Money Express",
    senderCountry: "JP",
    fundingLabel: "DCOM Japan bank / ATM deposit",
    product: {
      id: `dcom:jp-${input.destinationCurrency.toLowerCase()}`,
      label: fee !== null ? "DCOM Money Express · Japan remittance" : "DCOM Money Express · live JPY rate",
    },
    recipientAmount,
    feeAmount: fee,
    feeCurrency: "JPY",
    feeBreakdown: fee !== null ? `JPY ${fee.toLocaleString("en-US")} published DCOM remittance service fee` : "JPY remittance service fee confirmed in DCOM app",
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Minutes to 1 business day",
    source: { label: "DCOM live FX & fee schedule", url: fee !== null ? "https://sendmoney.co.jp/en/fee-rate" : "https://sendmoney.co.jp/en/fx-rate" },
    ...(fee === null ? { missing: ["DCOM JPY transfer fee for this corridor (confirm in the DCOM app)."] } : {}),
    notes: [
      `Read directly from DCOM Money Express Japan’s live FX board (1 JPY = ${rate} ${input.destinationCurrency}).`,
      fee !== null
        ? `Includes DCOM’s published ¥${fee.toLocaleString("en-US")} service fee deducted from the total JPY budget for apples-to-apples comparison (seasonal zero-fee campaigns may apply).`
        : "Exchange rate only; confirm DCOM’s JPY service fee for this corridor in the DCOM app.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Pangea Money Transfer (verified live HTTP 200 US -> 23 ccys 2026-12-16)    */
/* -------------------------------------------------------------------------- */

const PANGEA_TARGETS: Record<string, string> = {
  MX: "MXN", PH: "PHP", CO: "COP", DO: "DOP", GT: "GTQ", HN: "HNL", BD: "BDT",
  FR: "EUR", DE: "EUR", IT: "EUR", GH: "GHS", ID: "IDR", IN: "INR", KE: "KES",
  MY: "MYR", NP: "NPR", SG: "SGD", TH: "THB", UG: "UGX", VN: "VND",
  BF: "XOF", CI: "XOF", SN: "XOF",
};

const pangeaCalcShape = z.object({
  SendingAmount: z.object({ Amount: tgNumber, Currency: z.string().length(3) }),
  ReceivingAmount: z.object({ Amount: tgNumber, Currency: z.string().length(3) }),
  StandardRate: z.object({ Rate: tgNumber }),
  PromotionalRate: z.object({ Rate: tgNumber }).nullish(),
});

/**
 * Pangea Money Transfer live public US FX calculator across 23 outbound
 * corridors (MX, PH, CO, DO, GT, HN, BD, FR, DE, IT, GH, ID, IN, KE, MY, NP,
 * SG, TH, UG, VN, BF, CI, SN). Verified live HTTP 200 on 2026-12-16.
 * Returns the live standard exchange rate without fabricating debit/bank fees.
 */
export async function pangeaPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency !== "USD" || input.destinationCurrency === "USD") return null;
  if (context.direction === "send" && context.country !== "US") return null;
  if (context.paymentMethod && !["local_bank", "card", "transfer_service"].includes(context.paymentMethod)) return null;

  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const matches = Object.entries(PANGEA_TARGETS).filter(([, ccy]) => ccy === input.destinationCurrency);
  const target = wantedDest
    ? matches.find(([code]) => code === wantedDest)
    : matches.length === 1
      ? matches[0]
      : input.destinationCurrency === "EUR"
        ? matches.find(([code]) => code === "DE")
        : undefined;
  if (!target) return null;
  const [destCountry] = target;

  const params = new URLSearchParams({
    country: destCountry,
    amount: String(input.amount),
    inputType: "send",
  });
  const res = await fetcher(`https://api.gopangea.com/api/v1/marketing/fx-calc/calculate?${params}`, {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const parsed = pangeaCalcShape.safeParse(await res.json());
  if (!parsed.success) return null;
  const d = parsed.data;
  if (d.SendingAmount.Currency.toUpperCase() !== "USD" || d.ReceivingAmount.Currency.toUpperCase() !== input.destinationCurrency) return null;
  if (!(d.StandardRate.Rate > 0)) return null;
  const recipientAmount = Math.round(input.amount * d.StandardRate.Rate * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "pangea",
    providerName: "Pangea Money Transfer",
    senderCountry: "US",
    fundingLabel: "US debit card or bank",
    product: { id: `pangea:us-${destCountry.toLowerCase()}`, label: "Pangea · live FX rate" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: "USD",
    feeBreakdown: "Transfer fee varies by funding method and corridor (confirm in Pangea app)",
    rate: d.StandardRate.Rate,
    paymentMethods: ["local_bank", "card", "transfer_service"],
    delivery: "Minutes to 1 business day",
    source: { label: "Pangea live FX calculator", url: "https://www.pangeamoneytransfer.com/" },
    missing: ["Pangea transfer fee (varies by debit card vs bank funding and payout rail in the Pangea app)."],
    notes: [
      `Read directly from Pangea’s live US FX calculator for USD → ${input.destinationCurrency} (${destCountry}) at standard rate ${d.StandardRate.Rate}.`,
      ...(d.PromotionalRate && d.PromotionalRate.Rate > d.StandardRate.Rate
        ? [`Pangea also shows a first-transfer promo rate of ${d.PromotionalRate.Rate}; standard rate used here.`]
        : []),
      "Exchange rate only; confirm the exact USD transfer fee in the Pangea app.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Félix Pago (verified live HTTP 200 US -> LatAm rates API 2026-12-16)       */
/* -------------------------------------------------------------------------- */

const FELIX_TARGETS: Record<string, string> = {
  MX: "MXN", CO: "COP", HN: "HNL", DO: "DOP", GT: "GTQ", BR: "BRL", PE: "PEN", CR: "CRC",
};

const felixRatesShape = z.object({
  rates: z.record(z.string(), z.object({
    base: tgNumber.optional(),
    promo_txn_1: tgNumber.optional(),
  })),
});

async function loadFelixPagoRates(fetcher: typeof fetch) {
  const res = await fetcher("https://fx-engine.prod.fpago.com/v1/public/rates", {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const parsed = felixRatesShape.safeParse(await res.json());
  return parsed.success ? parsed.data.rates : null;
}

/**
 * Félix Pago live public US -> LatAm exchange-rate feed (MXN, COP, HNL, DOP,
 * GTQ, BRL, PEN, CRC). Verified live HTTP 200 on 2026-12-16. Returns the live
 * standard `base` rate without fabricating country-specific transfer fees.
 */
export async function felixPagoPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = true): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency !== "USD" || input.destinationCurrency === "USD") return null;
  if (context.direction === "send" && context.country !== "US") return null;
  if (context.paymentMethod && !["local_bank", "card", "transfer_service"].includes(context.paymentMethod)) return null;

  const match = Object.entries(FELIX_TARGETS).find(([, ccy]) => ccy === input.destinationCurrency);
  if (!match) return null;
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  if (wantedDest && wantedDest !== match[0]) return null;

  const rates = await (cache ? shared("felix-pago:rates", 30_000, () => loadFelixPagoRates(fetcher)) : loadFelixPagoRates(fetcher)).catch(() => null);
  const entry = rates?.[input.destinationCurrency];
  if (!entry?.base || !(entry.base > 0)) return null;
  const recipientAmount = Math.round(input.amount * entry.base * 100) / 100;
  if (!(recipientAmount > 0)) return null;

  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "felix-pago",
    providerName: "Félix Pago",
    senderCountry: "US",
    fundingLabel: "US debit card (WhatsApp)",
    product: { id: `felix-pago:us-${input.destinationCurrency.toLowerCase()}`, label: "Félix Pago · live LatAm FX rate" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: "USD",
    feeBreakdown: "First transfer free; standard transfer fee confirmed in WhatsApp flow",
    rate: entry.base,
    paymentMethods: ["card", "transfer_service"],
    delivery: "Minutes",
    source: { label: "Félix Pago live FX engine", url: "https://www.felixpago.com/" },
    missing: ["Félix Pago transfer fee ($2.99 standard debit-card fee after free first transfer; varies by country and payout rail)."],
    notes: [
      `Read directly from Félix Pago’s live FX engine for USD → ${input.destinationCurrency} (standard rate ${entry.base}).`,
      ...(entry.promo_txn_1 && entry.promo_txn_1 > entry.base
        ? [`Félix Pago also publishes a first-transfer promo rate of ${entry.promo_txn_1}; standard rate shown for comparison.`]
        : []),
      "Exchange rate only; confirm the exact corridor transfer fee in Félix Pago.",
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* OrbitRemit (verified live HTTP 201 rates + HTTP 200 fees on 2026-12-19)    */
/* -------------------------------------------------------------------------- */

const ORBITREMIT_ORIGINS: Record<string, string> = {
  AU: "AUD",
  NZ: "NZD",
};

const ORBITREMIT_TARGETS = new Set([
  "AUD", "BDT", "CAD", "CHF", "CNY", "DKK", "EUR", "FJD", "GBP", "HKD", "IDR", "INR", "JPY", "KRW",
  "LKR", "MYR", "NOK", "NPR", "NZD", "PHP", "PKR", "PLN", "SEK", "SGD", "THB", "TOP", "USD", "VND", "WST", "ZAR",
]);

const orbitRemitRateShape = z.object({
  type: z.literal("success"),
  data: z.object({
    data: z.object({
      attributes: z.object({
        send_currency: z.string().length(3),
        payout_currency: z.string().length(3),
        send_amount: tgNumber,
        payout_amount: tgNumber,
        rate: tgNumber,
        standard_rate: tgNumber.optional(),
        standard_payout_amount: tgNumber.optional(),
        standard_send_amount: tgNumber.optional(),
        promotion_rate: tgNumber.nullish(),
        created_at: z.string().optional(),
      }),
    }),
  }),
});

const orbitRemitFeeShape = z.object({
  status: z.literal("success"),
  data: z.object({
    fee: tgNumber,
    send_amount: tgNumber.optional(),
    recipient_type: z.string().optional(),
    send_currency: z.string().length(3),
    payout_currency: z.string().length(3),
  }),
});

/**
 * OrbitRemit live public calculator across Australia (AUD) and New Zealand (NZD)
 * to 29 destination currencies each (58 corridors, including NPR, LKR, BDT, PKR,
 * PHP, INR, VND, IDR, THB, MYR, FJD, WST, TOP).
 * Uses `standard_rate` (never promo-inflated) alongside OrbitRemit's live
 * `/api/fees` response. Verified live HTTP 201/200 on 2026-12-19.
 */
export async function orbitRemitPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  if (!ORBITREMIT_TARGETS.has(input.destinationCurrency) || input.sourceCurrency === input.destinationCurrency) return null;
  const originEntry = Object.entries(ORBITREMIT_ORIGINS).find(([, ccy]) => ccy === input.sourceCurrency);
  if (!originEntry) return null;
  const [origin] = originEntry;
  if (context.direction === "send" && context.country !== origin) return null;
  if (input.amount < 10) return null;

  const business = context.direction === "send" && context.profile === "business";
  const route = business ? orbitBusinessRoute(input) : null;
  if (business && !route) return null;
  // The calculator adds the fee. Ask for the principal inside the budget,
  // then independently verify its fee with the live bank-account response.
  const principal = route ? (Math.round(input.amount * 100) - route.fee * 100) / 100 : input.amount;
  if (principal < 10) return null;

  const [rateRes, feeRes] = await Promise.all([
    fetcher("https://www.orbitremit.com/api/rates", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(4_500),
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sendCurrency: input.sourceCurrency,
        payoutCurrency: input.destinationCurrency,
        amount: String(principal),
        recipientType: "bank_account",
        focus: "send",
      }),
    }).catch(() => null),
    fetcher(`https://www.orbitremit.com/api/fees?${new URLSearchParams({
      send: input.sourceCurrency,
      payout: input.destinationCurrency,
      amount: String(principal),
      type: "bank_account",
    })}`, {
      redirect: "error",
      signal: AbortSignal.timeout(4_500),
      cache: "no-store",
      headers: { Accept: "application/json" },
    }).catch(() => null),
  ]);
  if (!rateRes?.ok || !feeRes?.ok) return null;
  const parsedRate = orbitRemitRateShape.safeParse(await rateRes.json().catch(() => null));
  const parsedFee = orbitRemitFeeShape.safeParse(await feeRes.json().catch(() => null));
  if (!parsedRate.success || !parsedFee.success) return null;

  const a = parsedRate.data.data.data.attributes;
  const f = parsedFee.data.data;
  if (a.send_currency.toUpperCase() !== input.sourceCurrency || a.payout_currency.toUpperCase() !== input.destinationCurrency) return null;
  if (f.send_currency.toUpperCase() !== input.sourceCurrency || f.payout_currency.toUpperCase() !== input.destinationCurrency) return null;
  if (Math.abs(a.send_amount - principal) > 0.011) return null;

  if (route) {
    // No extrapolation from an offer or from a quote for a different debit.
    // Both endpoints must identify the same principal to the cent.
    if (!a.created_at || !a.standard_rate || a.standard_rate <= 0 ||
        !a.standard_payout_amount || a.standard_payout_amount <= 0 || a.standard_send_amount !== principal ||
        a.send_amount !== principal || f.send_amount !== principal || f.recipient_type !== "bank_account" ||
        f.fee !== route.fee || Math.round((principal + f.fee) * 100) !== Math.round(input.amount * 100) ||
        (route.max !== undefined && a.standard_payout_amount > route.max) ||
        Math.abs(a.standard_payout_amount - principal * a.standard_rate) > 0.010001) return null;
  }

  const rate = a.standard_rate && a.standard_rate > 0 ? a.standard_rate : a.rate;
  const feeAmount = Math.round(f.fee * 100) / 100;
  if (!(rate > 0) || feeAmount < 0 || feeAmount >= input.amount) return null;
  const rawPayout = a.standard_payout_amount && a.standard_payout_amount > 0 ? a.standard_payout_amount : a.payout_amount;
  if (Math.abs(rawPayout - principal * rate) > Math.max(1, rawPayout * 0.01)) return null;
  const recipientAmount = route ? rawPayout : feeDeductedPayout(input.amount, feeAmount, rate);
  if (!recipientAmount) return null;

  const created = a.created_at?.replace(" ", "T");
  const utc = created && !/(?:Z|[+-]\d\d:?\d\d)$/i.test(created) ? created + "Z" : created;
  const time = observationTime(utc, now, 600_000);
  if (!time) return null;
  const { observed, expiresAt } = time;
  if (route) {
    const to = input.destinationCurrency;
    const delivery = to === "PHP" && recipientAmount > 50_000 ? "1–2 business days"
      : to === "PHP" || to === "INR" ? "Same working day" : "1–3 business days";
    return {
      ...publicPrice(observed), expiresAt,
      providerSlug: "orbitremit", providerName: "OrbitRemit", senderCountry: origin,
      requestedProfile: "business",
      optionScope: { from: input.sourceCurrency, to, amount: input.amount, profile: "business" },
      // The calculator names the bank payout. The bank funding option is
      // published separately, never claim it was echoed in the response.
      observedMethods: { payIn: "", payOut: "Bank deposit" },
      fundingLabel: "Bank transfer", paymentMethods: ["local_bank", "transfer_service"],
      product: { id: route.id, label: "OrbitRemit · business bank transfer" },
      recipientAmount, feeAmount, feeCurrency: input.sourceCurrency, rate, delivery,
      source: { label: "OrbitRemit standard bank calculator", url: route.url },
      notes: [
        "Uses the standard bank payout with bank funding. The price excludes new-customer offers and card funding.",
        "Delivery starts when OrbitRemit receives payment. Confirm the rate, funding fee and account limits before sending.",
        ...(to === "INR" ? ["Confirm the INR 1.5 million business invoice and daily limits."] : []),
        ...(to === "PHP" && recipientAmount >= 500_000 ? ["OrbitRemit requires extra documents for transfers of PHP 500,000 or more."] : []),
      ],
    };
  }
  return {
    ...publicPrice(observed),
    expiresAt,
    providerSlug: "orbitremit",
    providerName: "OrbitRemit",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    senderCountry: origin,
    fundingLabel: "Bank transfer",
    product: { id: `orbitremit:${origin.toLowerCase()}-${input.destinationCurrency.toLowerCase()}-bank`, label: "OrbitRemit · bank deposit" },
    recipientAmount,
    feeAmount,
    feeCurrency: input.sourceCurrency,
    rate,
    paymentMethods: ["local_bank", "transfer_service"],
    delivery: "Same day to 2 business days",
    source: { label: "OrbitRemit live calculator API", url: "https://www.orbitremit.com/" },
    notes: [
      "Confirm recipient bank eligibility and account verification in OrbitRemit.",
      `Read directly from OrbitRemit’s live rates and fees API for ${input.sourceCurrency} → ${input.destinationCurrency} (standard rate ${rate}, fee ${input.sourceCurrency} ${feeAmount.toFixed(2)}).`,
      ...(feeAmount > 0 ? [`Net payout reflects OrbitRemit’s ${input.sourceCurrency} ${feeAmount.toFixed(2)} fee deducted from a ${input.amount} ${input.sourceCurrency} budget (OrbitRemit adds the fee on top at checkout).`] : []),
      ...(a.promotion_rate && a.promotion_rate > rate ? [`OrbitRemit also shows a first-transfer promo rate of ${a.promotion_rate}; standard rate shown here.`] : []),
    ],
  };
}

/* -------------------------------------------------------------------------- */
/* Profee (verified live HTTP 200 EU/UK -> 46 destination currencies 2026-12) */
/* -------------------------------------------------------------------------- */

const PROFEE_ORIGINS: Record<string, string> = {
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  GR: "EUR", LU: "EUR", SK: "EUR", SI: "EUR", LT: "EUR", LV: "EUR", EE: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
  GB: "GBP", CH: "CHF", PL: "PLN", CZ: "CZK", DK: "DKK", HU: "HUF", IS: "ISK", NO: "NOK", RO: "RON", SE: "SEK",
};

const PROFEE_TARGETS = new Set([
  "ALL", "AMD", "AZN", "BDT", "BRL", "CHF", "CLP", "COP", "CRC", "CZK", "DKK", "EGP", "GBP", "GEL", "GHS",
  "GTQ", "HUF", "IDR", "ILS", "INR", "ISK", "JOD", "KES", "KZT", "LKR", "MAD", "MXN", "MYR", "NGN", "NOK",
  "NPR", "PEN", "PHP", "PKR", "PLN", "RON", "RSD", "SEK", "THB", "TND", "TRY", "UAH", "USD", "UYU", "UZS", "VND",
  // Expanded destinations verified live HTTP 200 on profee.com/api/currency-rates (2026-12-19)
  "AED", "ARS", "AUD", "BHD", "BWP", "CAD", "CNY", "HKD", "KHR", "KRW", "KWD", "MUR",
  "NZD", "OMR", "QAR", "RWF", "SAR", "SGD", "TZS", "UGX", "XAF", "XOF", "ZAR", "ZMW",
]);

const profeeRateShape = z.object({
  status: z.object({ code: z.literal("OK") }),
  body: z.object({
    rate: tgNumber,
    from: z.string().length(3),
    to: z.string().length(3),
    fromDate: z.string().optional(),
    tillDate: z.string().optional(),
  }),
});

/**
 * Profee live public exchange-rate API across 11 European/UK sending currencies
 * (EUR, GBP, CHF, PLN, CZK, DKK, HUF, ISK, NOK, RON, SEK) and 46 destinations
 * including Serbia (RSD), Albania (ALL), Armenia (AMD), Azerbaijan (AZN),
 * Georgia (GEL), Kazakhstan (KZT), Uzbekistan (UZS), Ukraine (UAH), Iceland
 * (ISK), Tunisia (TND), Morocco (MAD), Jordan (JOD), Nepal (NPR), Sri Lanka
 * (LKR), Costa Rica (CRC), Guatemala (GTQ), and Uruguay (UYU).
 * Verified live HTTP 200 on 2026-12-19. Returns live rate without fabricating
 * corridor-specific subsequent-transfer fees.
 */
export async function profeePublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = personalTransfer(input);
  if (!context || input.sourceCurrency === input.destinationCurrency) return null;
  if (context.paymentMethod && !["card", "local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  if (!PROFEE_TARGETS.has(input.destinationCurrency)) return null;

  const origins = Object.entries(PROFEE_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && origins.length > 1;
  const originEntry = context.direction === "send"
    ? origins.find(([code]) => code === context.country)
    : origins.length === 1
      ? origins[0]
      : representativeEuOrigin
        ? origins.find(([code]) => code === "DE") ?? origins[0]
        : undefined;
  if (!originEntry) return null;
  const [origin] = originEntry;

  const res = await fetcher(`https://www.profee.com/api/currency-rates/${input.sourceCurrency}-${input.destinationCurrency}`, {
    redirect: "error",
    signal: AbortSignal.timeout(4_500),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return null;
  const parsed = profeeRateShape.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return null;
  const b = parsed.data.body;
  if (b.from.toUpperCase() !== input.sourceCurrency || b.to.toUpperCase() !== input.destinationCurrency || !(b.rate > 0)) return null;

  const recipientAmount = Math.round(input.amount * b.rate * 100) / 100;
  if (!(recipientAmount > 0)) return null;
  const expiresAt = new Date(now.getTime() + quoteLifetime).toISOString();
  return {
    ...publicPrice(now),
    expiresAt,
    providerSlug: "profee",
    providerName: "Profee",
    senderCountry: origin,
    fundingLabel: "Card or SEPA bank transfer",
    product: { id: `profee:${origin.toLowerCase()}-${input.destinationCurrency.toLowerCase()}`, label: "Profee · live FX rate" },
    recipientAmount,
    feeAmount: null,
    feeCurrency: input.sourceCurrency,
    feeBreakdown: "First transfer 0% fee; subsequent card/bank fee confirmed at checkout",
    rate: b.rate,
    paymentMethods: ["card", "local_bank", "transfer_service"],
    delivery: "Minutes",
    source: { label: "Profee live exchange-rate API", url: "https://www.profee.com/" },
    missing: ["Profee per-transfer fee after the 0%-fee first transfer (varies by corridor and card vs bank funding)."],
    notes: [
      `Read directly from Profee’s live currency-rate API for ${input.sourceCurrency} → ${input.destinationCurrency} (rate ${b.rate}).`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
      "Exchange rate only; confirm any transfer fee after the free first transfer in Profee.",
    ],
  };
}
