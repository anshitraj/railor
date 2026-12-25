import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";

const XFLOW = "https://www.xflowpay.com";
const LOCAL_BANKS = XFLOW + "/blog/transfer-money-to-india-without-fees";
const UAE_BANKS = XFLOW + "/blog/how-to-receive-money-from-uae-to-india";
const routes = {
  AED: { origin: "AE", path: "uae", bank: "Local AED transfer", id: "xflow:ae-in-local-starter", plan: "Starter", markup: 0.006 },
  USD: { origin: "US", path: "usa", bank: "ACH", id: "xflow:us-in-ach-growth", plan: "Growth", markup: 0.004 },
  GBP: { origin: "GB", path: "uk", bank: "Faster Payments", id: "xflow:gb-in-fps-starter", plan: "Starter", markup: 0.006 },
  CAD: { origin: "CA", path: "canada", bank: "EFT", id: "xflow:ca-in-eft-starter", plan: "Starter", markup: 0.006 },
} as const;
const lifetime = 15 * 60_000;
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// This is the provider's India-local publication time, not our HTTP retrieval time.
function publishedTime(value: string): number | null {
  const match = /^([A-Za-z]+) (\d{1,2}), (\d{4}), ([01]\d|2[0-3]):([0-5]\d) IST$/.exec(value);
  if (!match) return null;
  const month = months.indexOf(match[1]!);
  const day = Number(match[2]);
  const stamp = Date.UTC(Number(match[3]), month, day, Number(match[4]), Number(match[5]));
  if (month < 0 || !day || new Date(stamp).getUTCMonth() !== month) return null;
  return stamp - 330 * 60_000;
}

const calculator = z.object({
  amountInputlabel: z.string().max(20),
  currency: z.literal("INR"),
  xflowFxRateText: z.string().regex(/^\d{1,3}\.\d{4}$/),
  xflowConvertedAmountText: z.string().regex(/^(?:\d{1,8}|\d{1,3}(?:,\d{3}){1,2}|\d{1,2}(?:,\d{2}){1,2},\d{3})\.\d{2}$/),
  lastUpdatedAtText: z.string().max(45),
});

// Use only the tested variable-fee range. Do not convert Xflow's USD
// flat-fee thresholds to other currencies. For those currencies require the
// country calculator to return the exact Starter deposit at every amount.
function routeFor(input: PriceCheckInput) {
  const { amount, context, sourceCurrency } = input;
  if (!Object.hasOwn(routes, sourceCurrency) || input.destinationCurrency !== "INR" || input.destinationCountry !== "IN"
    || context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services"
    || (context.paymentMethod && context.paymentMethod !== "local_bank")
    || amount <= 5_000 || amount > 10_000 || Math.round(amount * 100) / 100 !== amount) return null;
  const route = routes[sourceCurrency as keyof typeof routes];
  if (sourceCurrency === "AED" && amount < 8_000) return null;
  if (route.origin !== context.country || (sourceCurrency !== "USD" && amount < 6_000)) return null;
  const path = "/send-money/" + route.path + "-to-india";
  return { ...route, path, url: XFLOW + path };
}

// Xflow charges this percentage as an FX deduction, not an extra payment.
// The smaller-amount calculator shows gross FX without the separate flat fee.
// Only the net INR returned by Xflow can establish a matching price.
// https://www.xflowpay.com/blog/xflow-vs-dodo-payments
// https://www.xflowpay.com/blog/xflow-vs-payglocal
function matchesPlan(amount: number, rate: number, payout: number, markup: number) {
  // Four decimals on the headline rate, two on the independently rounded payout.
  const net = amount * (1 - markup);
  return rate > 0 && payout > 0 && Math.abs(payout - net * rate) <= 0.005001 + net * 0.00005;
}

export async function xflowBusinessPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const route = routeFor(input);
  if (!route) return null;
  const data = await readCalculator(route.path, input.sourceCurrency, input.amount, fetcher, now, AbortSignal.timeout(4_000));
  if (!data) return null;
  return variableInvoice(input, route, data);
}

async function readCalculator(path: string, currency: string, amount: number, fetcher: typeof fetch, now: Date, signal: AbortSignal) {
  const endpoint = new URL("/api/send-money-calculator", XFLOW);
  endpoint.searchParams.set("path", path);
  endpoint.searchParams.set("amount", String(amount));
  const response = await fetcher(endpoint, {
    headers: { Accept: "application/json" }, cache: "no-store", redirect: "error", signal,
  });
  if (!response.ok) return null;
  const parsed = z.object({ calculator }).safeParse(await response.json());
  if (!parsed.success) return null;
  const data = parsed.data.calculator;
  if (data.amountInputlabel !== currency + " Amount") return null;
  const published = publishedTime(data.lastUpdatedAtText);
  if (!published || published > now.getTime() + 60_000 || published + lifetime <= now.getTime()) return null;
  const headlineRate = Number(data.xflowFxRateText);
  const recipientAmount = Number(data.xflowConvertedAmountText.replaceAll(",", ""));
  return { published, headlineRate, recipientAmount };
}

function variableInvoice(input: PriceCheckInput, route: NonNullable<ReturnType<typeof routeFor>>,
  { published, headlineRate, recipientAmount }: NonNullable<Awaited<ReturnType<typeof readCalculator>>>): PriceRow | null {
  if (!matchesPlan(input.amount, headlineRate, recipientAmount, route.markup)) return null;
  // Keep Xflow’s actual deposit. Multiplying the rounded four-place display
  // rate can otherwise move it by up to 50 paise on a 10,000 invoice.
  const feeAmount = input.amount * route.markup;
  const rate = recipientAmount / (input.amount - feeAmount);
  return {
    providerSlug: "xflow", providerName: "Xflow · Supplier on " + route.plan,
    product: { id: route.id, label: route.bank + " to a supplier’s Xflow " + route.plan + " account" },
    source: { label: "Xflow business invoice calculator", url: route.url },
    side: "payer", basis: "live_public", senderCountry: route.origin,
    optionScope: { from: input.sourceCurrency, to: "INR", amount: input.amount, profile: "business", selection: "published_band" },
    fundingLabel: route.bank, paymentMethods: ["local_bank"],
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    rate, recipientAmount, feeAmount, feeCurrency: input.sourceCurrency, totalCostPct: null,
    feeBreakdown: route.plan + " charges " + (route.markup * 100) + "% through the exchange rate. This is included in the displayed payout.",
    taxIncluded: null, taxNote: "Xflow states it charges no GST on the percentage fee.",
    receipt: "eFIRA for the Indian supplier", partial: true, delivery: route.origin === "CA" ? null : "Typically 1 business day",
    observedAt: new Date(published).toISOString(), expiresAt: new Date(published + lifetime).toISOString(),
    notes: [
      "Only for invoices from an Indian supplier using Xflow " + route.plan + ". Pay the supplier’s local receiving account by " + route.bank + ".",
      "The pre-fee rate is derived from Xflow’s INR deposit. The rate can change before the supplier withdraws. Check any fees from your bank.",
    ],
  };
}

const flatId = "xflow:ae-in-starter-flat";
const uaePage = XFLOW + "/send-money/uae-to-india";
const starterTerms = XFLOW + "/blog/xflow-vs-payglocal";

function smallUaeInvoice(input: PriceCheckInput) {
  const { context, amount } = input;
  return input.sourceCurrency === "AED" && input.destinationCurrency === "INR" && input.destinationCountry === "IN" &&
    context?.country === "AE" && context.direction === "send" && context.profile === "business" &&
    context.purpose === "services" && (!context.paymentMethod || context.paymentMethod === "local_bank") &&
    amount >= 500 && amount <= 7_000 && Math.round(amount * 100) / 100 === amount;
}

// Xflow's UAE guide values the invoice in AED/INR and its flat fee in USD/INR.
// Neither gross result alone is a payout. Keep this separate from the variable
// fee product and never treat the calculated net as a live provider response.
export async function xflowFlatRates(input: PriceCheckInput, fetcher: typeof fetch, now: Date) {
  if (!smallUaeInvoice(input)) return null;
  const signal = AbortSignal.timeout(4_000);
  const [aed, usd] = await Promise.all([
    readCalculator("/send-money/uae-to-india", "AED", input.amount, fetcher, now, signal),
    readCalculator("/send-money/usa-to-india", "USD", 12, fetcher, now, signal),
  ]);
  if (!aed || !usd || Math.abs(aed.published - usd.published) > 120_000 ||
      !matchesPlan(input.amount, aed.headlineRate, aed.recipientAmount, 0) ||
      !matchesPlan(12, usd.headlineRate, usd.recipientAmount, 0)) return null;
  return { aed, usd, amount: input.amount };
}

export function xflowFlatInvoice(input: PriceCheckInput, prices: Awaited<ReturnType<typeof xflowFlatRates>>,
  reference: number | undefined, amountUsd: number | null, now: Date): PriceRow | null {
  if (!smallUaeInvoice(input) || !prices || prices.amount !== input.amount || !reference || !Number.isFinite(reference) ||
      !amountUsd || !Number.isFinite(amountUsd) || amountUsd <= 12 || amountUsd > 2_000) return null;
  const { aed, usd } = prices;
  const stamp = Math.min(aed.published, usd.published);
  const expires = stamp + lifetime;
  const rate = aed.recipientAmount / input.amount;
  const feeAmount = usd.recipientAmount / rate;
  const impliedUsd = input.amount * 12 / feeAmount;
  if (expires <= now.getTime() || Math.abs(rate / reference - 1) > 0.03 ||
      impliedUsd <= 12 || impliedUsd > 2_000 || Math.abs(impliedUsd / amountUsd - 1) > 0.01) return null;
  return {
    providerSlug: "xflow", providerName: "Xflow · Supplier on Starter", side: "payer", senderCountry: "AE",
    basis: "published", partial: false, product: { id: flatId, label: "Local AED transfer to an Xflow Starter supplier" },
    source: { label: "Xflow UAE invoice payments", url: uaePage },
    rateSource: { url: XFLOW + "/send-money/usa-to-india", label: "Xflow USD fee conversion", observedAt: new Date(usd.published).toISOString() },
    optionScope: { from: "AED", to: "INR", amount: input.amount, profile: "business", selection: "published_band" },
    fundingLabel: routes.AED.bank, paymentMethods: ["local_bank"], delivery: "Typically 1 business day",
    observedAt: new Date(stamp).toISOString(), expiresAt: new Date(expires).toISOString(),
    rate, feeAmount, feeCurrency: "AED", totalCostPct: null,
    recipientAmount: Math.round((aed.recipientAmount - usd.recipientAmount) * 100) / 100,
    feeBreakdown: "Starter flat fee of USD 12 converted at Xflow’s USD/INR rate and deducted once from the invoice.",
    taxIncluded: null, taxNote: "Xflow adds no GST. Your supplier may owe reverse-charge GST separately on the flat fee.",
    notes: ["Calculated for a verified Indian supplier with a local AED collection account on Xflow Starter.",
      "Pay by domestic bank transfer. The rate at withdrawal and any fee charged by your bank can differ."],
  };
}

export function xflowBusinessEvidence(input: PriceCheckInput, row: PriceRow, amountUsd: number | null = null): BusinessEvidence | null {
  const scope = row.optionScope;
  if (row.product?.id === flatId) {
    if (!smallUaeInvoice(input) || row.providerSlug !== "xflow" || row.senderCountry !== "AE" ||
        row.side !== "payer" || row.basis !== "published" || row.source.url !== uaePage ||
        row.rateSource?.url !== XFLOW + "/send-money/usa-to-india" || row.feeCurrency !== "AED" ||
        !amountUsd || amountUsd <= 12 || amountUsd > 2_000 || !Number.isFinite(amountUsd) ||
        !row.feeAmount || row.feeAmount <= 0 || Math.abs(input.amount * 12 / row.feeAmount / amountUsd - 1) > 0.01 ||
        scope?.selection !== "published_band" || scope.profile !== "business" || scope.from !== "AED" || scope.to !== "INR" ||
        scope.amount !== input.amount || row.publicOffer || row.reportedDiscount ||
        row.fundingLabel !== routes.AED.bank || row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank" ||
        !row.rate || row.rate <= 0 || row.recipientAmount == null || row.recipientAmount <= 0 ||
        Math.abs((input.amount - row.feeAmount) * row.rate - row.recipientAmount) > .005001) return null;
    return { label: "Xflow Starter fee and GST", url: starterTerms, reviewedOn: "2026-12-25",
      bankFunding: { label: "Xflow local AED collections and fee conversion", url: UAE_BANKS } };
  }
  const route = routeFor(input);
  if (!route || row.providerSlug !== "xflow" || row.product?.id !== route.id || row.basis !== "live_public"
    || row.source.url !== route.url || row.senderCountry !== route.origin || row.side !== "payer" || row.publicOffer || row.reportedDiscount
    || scope?.selection !== "published_band" || scope.from !== input.sourceCurrency || scope.to !== "INR" || scope.amount !== input.amount
    || scope.profile !== "business" || row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank"
    || row.observedMethods?.payIn !== "" || row.observedMethods.payOut !== "Bank deposit" || row.fundingLabel !== route.bank
    || row.feeCurrency !== input.sourceCurrency || row.feeAmount !== input.amount * route.markup || !row.rate || !row.recipientAmount
    || !matchesPlan(input.amount, row.rate, row.recipientAmount, route.markup)) return null;
  return {
    label: "Xflow " + route.plan + " invoice prices and FX markup", url: XFLOW + "/blog/xflow-vs-dodo-payments",
    reviewedOn: "2026-12-25", bankFunding: { label: "Xflow local bank instructions", url: route.origin === "AE" ? UAE_BANKS : LOCAL_BANKS },
  };
}
