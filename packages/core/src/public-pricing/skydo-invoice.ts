import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { SKYDO_PUBLIC_FX_URL as endpoint, type skydoPublicFx } from "./skydo.js";

const terms = "https://www.skydo.com/pricing";
const markets = {
  USD: ["US", "usa", "ACH", "1–3 business days"],
  GBP: ["GB", "uk", "Faster Payments", "2 business days"],
  EUR: ["DE", "germany", "SEPA Credit Transfer", "2–3 business days"],
  CAD: ["CA", "canada", "EFT", "2–5 business days"],
  SGD: ["SG", "singapore", "FAST", "2–4 business days"],
  AUD: ["AU", "australia", "BECS", "2–6 business days"],
} as const;

function routeFor(input: PriceCheckInput) {
  const { amount, context, sourceCurrency: from } = input;
  if (!Object.hasOwn(markets, from) || input.destinationCurrency !== "INR" || input.destinationCountry !== "IN"
    || context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services"
    || (context.paymentMethod && context.paymentMethod !== "local_bank") || amount < 100 || amount > 10_000
    || Math.round(amount * 100) / 100 !== amount) return null;
  const [country, path, bank, delivery] = markets[from as keyof typeof markets];
  if (context.country !== country) return null;
  return { country, bank, delivery, url: "https://www.skydo.com/send-money-to-india/from-" + path,
    id: "skydo:" + country.toLowerCase() + "-in-supplier-standard" };
}

const tier = (usd: number) => usd <= 2_000 ? 19 : usd <= 10_000 ? 29 : 0;
const rounds = (amount: number) => Math.round(amount * 100) / 100;

// Standard invoice collection via the supplier's local account. Use the live
// timestamped rate and USD cross already fetched for this exact currency pair.
// No fallback to a generic FX benchmark or a different country's wire.
export function skydoInvoicePrice(input: PriceCheckInput, fx: Awaited<ReturnType<typeof skydoPublicFx>>,
  reference: number | undefined, amountUsd: number | null, now: Date): PriceRow | null {
  const route = routeFor(input);
  if (!route || !fx || fx.source !== endpoint || !reference || !Number.isFinite(reference) || reference <= 0
    || !Number.isFinite(fx.rate) || fx.rate <= 0 || Math.abs(fx.rate / reference - 1) > .03
    || !fx.usdRate || !Number.isFinite(fx.usdRate) || fx.usdRate <= 0) return null;
  const age = now.getTime() - Date.parse(fx.observedAt);
  if (!Number.isFinite(age) || age < -60_000 || age >= 600_000) return null;
  const { sourceCurrency: from, amount } = input;
  const usd = amount * fx.usdRate;
  if (from === "USD" ? fx.usdRate !== 1 : (!amountUsd || !Number.isFinite(amountUsd)
    || Math.abs(usd / amountUsd - 1) > .03 || tier(usd) !== tier(amountUsd))) return null;
  // Flat USD fee or 0.3% in invoice currency above USD 10k. GST only on fee.
  const flat = tier(usd);
  const feeAmount = (flat ? flat / fx.usdRate : amount * .003) * 1.18;
  const recipientAmount = rounds((amount - feeAmount) * fx.rate);
  if (!Number.isFinite(recipientAmount) || recipientAmount <= 0 || amount * fx.rate > 2_500_000) return null;
  return {
    providerSlug: "skydo", providerName: "Skydo · Supplier account",
    product: { id: route.id, label: "Skydo Standard · " + route.bank + " invoice payment" },
    senderCountry: route.country, side: "payer", basis: "published", partial: false,
    source: { url: route.url, label: "Skydo supplier invoices from " + route.country },
    rateSource: { url: endpoint, label: "Skydo calculator FX feed", observedAt: fx.observedAt },
    observedAt: fx.observedAt, expiresAt: new Date(Date.parse(fx.observedAt) + 600_000).toISOString(),
    rate: fx.rate, feeAmount, feeCurrency: from, recipientAmount, totalCostPct: null, delivery: route.delivery,
    optionScope: { from, to: "INR", amount, profile: "business", selection: "published_band" },
    fundingLabel: route.bank, paymentMethods: ["local_bank"],
    taxIncluded: true, taxNote: "Includes 18% GST on the Skydo transaction fee.",
    receipt: "FIRA for the Indian supplier",
    feeBreakdown: (flat ? "USD " + flat : "0.3%") + " plus 18% GST on that fee, deducted from the supplier’s payout.",
    notes: [
      "For standard invoices from an Indian business with a Skydo account. Pay its local account by " + route.bank + ".",
      "Calculated using Skydo’s published fees and current FX rate. The rate and USD-equivalent fee tier can change before conversion. Your bank may charge separately.",
    ],
  };
}

export function skydoInvoiceEvidence(input: PriceCheckInput, row: PriceRow, amountUsd: number | null): BusinessEvidence | null {
  const route = routeFor(input);
  const scope = row.optionScope;
  const usd = input.sourceCurrency === "USD" ? input.amount : amountUsd;
  if (!route || !usd || !Number.isFinite(usd) || usd <= 0 || row.providerSlug !== "skydo" || row.product?.id !== route.id
    || row.senderCountry !== route.country || row.source.url !== route.url || row.rateSource?.url !== endpoint
    || row.rateSource.observedAt !== row.observedAt || row.basis !== "published" || row.side !== "payer"
    || row.fundingLabel !== route.bank || row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank"
    || scope?.selection !== "published_band" || scope.profile !== "business" || scope.amount !== input.amount
    || scope.from !== input.sourceCurrency || scope.to !== "INR" || !row.taxIncluded || row.feeCurrency !== input.sourceCurrency
    || !row.rate || row.rate <= 0 || !row.feeAmount || row.feeAmount <= 0 || row.reportedDiscount || row.publicOffer
    || !row.recipientAmount || row.recipientAmount <= 0 || row.recipientAmount !== rounds((input.amount - row.feeAmount) * row.rate)) return null;
  const flat = tier(usd);
  const fee = (flat ? flat * input.amount / usd : input.amount * .003) * 1.18;
  if (Math.abs(fee / row.feeAmount - 1) > (flat && input.sourceCurrency !== "USD" ? .03 : 1e-8)) return null;
  return {
    label: "Skydo Standard fees and GST", url: terms, reviewedOn: "2026-12-25",
    bankFunding: { label: "Skydo local bank instructions", url: route.url },
  };
}
