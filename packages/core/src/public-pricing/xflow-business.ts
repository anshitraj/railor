import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";

const XFLOW = "https://www.xflowpay.com";
const LOCAL_BANKS = XFLOW + "/blog/transfer-money-to-india-without-fees";
const routes = {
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
// flat-fee thresholds to GBP or CAD. For those currencies require the
// country calculator to return the exact Starter deposit at every amount.
function routeFor(input: PriceCheckInput) {
  const { amount, context, sourceCurrency } = input;
  if (!Object.hasOwn(routes, sourceCurrency) || input.destinationCurrency !== "INR" || input.destinationCountry !== "IN"
    || context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services"
    || (context.paymentMethod && context.paymentMethod !== "local_bank")
    || amount <= 5_000 || amount > 10_000 || Math.round(amount * 100) / 100 !== amount) return null;
  const route = routes[sourceCurrency as keyof typeof routes];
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
  const endpoint = new URL("/api/send-money-calculator", XFLOW);
  endpoint.searchParams.set("path", route.path);
  endpoint.searchParams.set("amount", String(input.amount));
  const response = await fetcher(endpoint, {
    headers: { Accept: "application/json" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) return null;
  const parsed = z.object({ calculator }).safeParse(await response.json());
  if (!parsed.success) return null;
  const data = parsed.data.calculator;
  if (data.amountInputlabel !== input.sourceCurrency + " Amount") return null;
  const published = publishedTime(data.lastUpdatedAtText);
  if (!published || published > now.getTime() + 60_000 || published + lifetime <= now.getTime()) return null;
  const headlineRate = Number(data.xflowFxRateText);
  const recipientAmount = Number(data.xflowConvertedAmountText.replaceAll(",", ""));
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

export function xflowBusinessEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const scope = row.optionScope;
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
    reviewedOn: "2026-12-25", bankFunding: { label: "Xflow local bank instructions", url: LOCAL_BANKS },
  };
}
