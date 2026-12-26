import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { airwallexBankDetails, airwallexPause as pause, computeAirwallexFees } from "./airwallex.js";
import type { BusinessEvidence } from "./business-send.js";

const origins = {
  US: {
    from: "USD", fundingLabel: "US bank transfer (ACH)", rail: "domestic ACH",
    schedule: "https://www.airwallex.com/en-us/terms/fee-schedule",
    funding: "https://www.airwallex.com/en-us/blog/send-and-receive-international-money-transfers-with-airwallex",
    eligibility: "For approved US Explore accounts with no monthly charge. This applies to customers who joined before 21 Dec 2026 or qualify for the $10,000 balance waiver.",
  },
  MY: {
    from: "MYR", fundingLabel: "Bank transfer (DuitNow)", rail: "DuitNow",
    schedule: "https://www.airwallex.com/en-my/terms/fee-schedule",
    funding: "https://www.airwallex.com/en-my/business-account/transfers/",
    eligibility: "For approved Malaysian businesses on standard pricing. Select a domestic UAEFTS payout to an AED bank account.",
  },
  DE: {
    from: "EUR", fundingLabel: "Bank transfer (SEPA)", rail: "SEPA",
    // The generic /en-eu/terms/fee-schedule applies to French customers only.
    schedule: "https://www.airwallex.com/de-de/terms/fee-schedule-non-french-customers",
    funding: "https://help.airwallex.com/hc/en-gb/articles/900001759623-Which-currencies-can-I-get-a-Global-Account-in-and-what-payments-can-I-receive",
    eligibility: "For approved German Explore accounts with the €10,000 deposit or balance waiver and no additional VAT on this transfer.",
  },
} as const;
const calculator = "https://www.airwallex.com/api/fx/fxRate/indicativeQuote";
const lifetime = 300_000;

// Local business accounts without subscription cost. ACH, DuitNow and SEPA deposits
// are free. The payer reserves the flat local transfer charge before FX.
// No paid FX hold, card, auto-conversion or SWIFT wire is included.
// The generic calculator accepts a caller-defined margin and cannot establish
// payout coverage. Pin each independently reviewed domestic rail and fee.
// Exclude BRL and COP (additional transaction taxes), and personal-only routes.
const markets = new Map<string, readonly [string, number, number]>([
  ["JPY", ["JP", 7, 0.5]], ["PHP", ["PH", 1, 1]], ["IDR", ["ID", 1, 1]],
  ["VND", ["VN", 2, 1]], ["NPR", ["NP", 2, 1]], ["LKR", ["LK", 2, 1]],
  ["MXN", ["MX", 1, 1]], ["KES", ["KE", 2, 1]], ["AED", ["AE", 0, 0.6]],
]);

function route(input: PriceCheckInput) {
  const { context, amount, sourceCurrency, destinationCurrency: to, destinationCountry: country } = input;
  const market = markets.get(to);
  const origin = context?.country;
  if (!market || !country || market[0] !== country || !context || !(origin === "US" || origin === "DE" || origin === "MY") ||
      (origin === "DE" && to !== "JPY") || (origin === "MY") !== (to === "AED") || origins[origin].from !== sourceCurrency ||
      context.profile !== "business" || context.direction !== "send" || context.purpose !== "services" ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      !(amount >= 100 && amount <= 10_000) || Math.round(amount * 100) / 100 !== amount) return null;
  const source = origins[origin];
  const fees = computeAirwallexFees(origin, sourceCurrency, to, amount);
  if (!fees || fees.schedule.fxMarginPct !== market[2] || !fees.schedule.localFeePublished ||
      fees.schedule.localFee.kind !== "flat" || fees.schedule.localFee.currency !== sourceCurrency ||
      fees.schedule.scheduleUrl !== source.schedule || fees.localFeeInSource !== market[1]) return null;
  const fee = fees.localFeeInSource;
  const principal = Math.round(fees.convertPrincipal * 100) / 100;
  const params = new URLSearchParams({ sellAmount: String(principal), sellCcy: sourceCurrency,
    buyCcy: to, feePercent: String(market[2]) });
  const plan = origin === "MY" ? "Standard" : "Explore";
  const network = origin === "DE" ? "sepa" : origin === "MY" ? "duitnow" : "ach";
  return { ...source, origin, to, plan, fee, principal, margin: market[2], endpoint: calculator + "?" + params,
    id: "airwallex:" + origin.toLowerCase() + "-" + country.toLowerCase() + "-" + plan.toLowerCase() + "-" + network };
}

export function hasAirwallexBankPrice(input: PriceCheckInput): boolean {
  return route(input) !== null;
}

const positive = z.number().finite().positive();
const quote = z.object({
  ccyPair: z.string(), clientRate: positive, awxRate: positive, sellAmount: positive,
  buyAmount: positive, createdAt: positive.int(),
}).strict();

// https://www.airwallex.com/docs/payouts/how-airwallex-payouts-work/currency-precision
// The FX calculator can return cents for KES but bank deposits only take
// whole shillings. Request the whole amount within budget, never round up.
function payout(input: PriceCheckInput, principal: number, rate: number, buyAmount: number) {
  const to = input.destinationCurrency;
  const scale = to === "JPY" || to === "VND" ? 1 : 100;
  if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(buyAmount) || buyAmount > Number.MAX_SAFE_INTEGER / scale ||
      Math.round(buyAmount * scale) / scale !== buyAmount ||
      Math.abs(principal * rate - buyAmount) > .500001 / scale) return null;
  const value = to === "KES" ? Math.floor(buyAmount) : buyAmount;
  if ((to === "IDR" && value > 300_000_000) || !(value > 0)) return null;
  const rail = airwallexBankDetails(input, value, principal);
  if (!rail || rail.individualOnly || rail.unavailable) return null;
  return { value, rail };
}

export async function airwallexBankPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const r = route(input);
  if (!r || pause.active() || !Number.isFinite(now.getTime())) return null;
  try {
    const response = await fetcher(r.endpoint, {
      headers: { Accept: "application/json" }, redirect: "error", credentials: "omit", cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    pause.record(response);
    if (response.status !== 200 || pause.denied() ||
        !/^application\/json\b/i.test(response.headers.get("content-type") ?? "") ||
        Number(response.headers.get("content-length")) > 4096) return null;
    const text = await response.text();
    if (text.length > 4096) return null;
    const fx = quote.parse(JSON.parse(text));
    const age = now.getTime() - fx.createdAt;
    // The MYR/AED calculator expresses the pair as AEDMYR. The client
    // buys at a higher inverse rate. The other reviewed pairs are direct.
    const inverse = r.origin === "MY";
    const pair = inverse ? r.to + r.from : r.from + r.to;
    const factor = 1 + (inverse ? 1 : -1) * r.margin / 100;
    if (fx.ccyPair !== pair || fx.sellAmount !== r.principal ||
        age < -60_000 || age >= lifetime || Math.abs(fx.clientRate / fx.awxRate - factor) > 1e-6) return null;
    const rate = inverse ? 1 / fx.clientRate : fx.clientRate;
    const net = payout(input, r.principal, rate, fx.buyAmount);
    if (!net) return null;
    const { value, rail } = net;
    const observedAt = new Date(fx.createdAt).toISOString();
    const notes = [
      r.eligibility,
      "Fund in " + r.from + " by " + r.rail + ", then select a local bank payout. Timing begins after funding and approval. Confirm the rate at conversion.",
      ...rail.conditions,
    ];
    if (r.to === "PHP" && value > 50_000) notes.push("PESONet applies above PHP 50,000. Additional information may be required.");
    if (r.to === "KES") notes.push("Select a whole-shilling payout within the budget. A fraction of a shilling may remain unspent.");
    return {
      providerSlug: "airwallex", providerName: "Airwallex · " + r.plan,
      product: { id: r.id, label: "Airwallex " + r.origin + " " + r.plan + " · Local " + r.to + " bank payment" },
      senderCountry: r.origin, basis: "published", partial: false, side: "payer",
      publishedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" },
      fundingLabel: r.fundingLabel, paymentMethods: ["local_bank", "transfer_service"],
      optionScope: { from: r.from, to: r.to, amount: input.amount, profile: "business", selection: "published_band" },
      recipientAmount: value, rate, feeAmount: r.fee, feeCurrency: r.from, totalCostPct: null,
      feeBreakdown: r.from + " " + r.fee + " local payout fee. The " + r.margin + "% FX margin is already included in the rate.",
      delivery: rail.duration, observedAt, expiresAt: new Date(fx.createdAt + lifetime).toISOString(),
      source: { label: "Airwallex " + r.origin + " " + r.plan + " fees", url: r.schedule },
      rateSource: { label: "Airwallex indicative FX calculator", url: r.endpoint, observedAt },
      notes,
    };
  } catch { return null; }
}

export function airwallexBankEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const r = route(input), scope = row.optionScope;
  if (!r || row.providerSlug !== "airwallex" || row.product?.id !== r.id || row.basis !== "published" ||
      row.side !== "payer" || row.senderCountry !== r.origin || row.source.url !== r.schedule ||
      row.rateSource?.observedAt !== row.observedAt || row.reportedDiscount || row.publicOffer || row.publicComparison ||
      row.publishedMethods?.payIn !== "Bank transfer" || row.publishedMethods.payOut !== "Bank deposit" ||
      row.fundingLabel !== r.fundingLabel || row.observedMethods || row.paymentMethods?.length !== 2 ||
      row.paymentMethods[0] !== "local_bank" || row.paymentMethods[1] !== "transfer_service" ||
      scope?.selection !== "published_band" || scope.profile !== "business" || scope.amount !== input.amount ||
      scope.from !== r.from || scope.to !== r.to || row.feeCurrency !== r.from || row.feeAmount !== r.fee ||
      Date.parse(row.expiresAt ?? "") - Date.parse(row.observedAt) !== lifetime ||
      !row.rate || !row.recipientAmount || row.feeItems || row.missing?.length || row.partial) return null;
  if (row.rateSource?.url !== r.endpoint) return null;
  const received = r.to === "KES" ? Math.round(r.principal * row.rate * 100) / 100 : row.recipientAmount;
  const net = payout(input, r.principal, row.rate, received);
  if (!net || net.value !== row.recipientAmount || row.delivery !== net.rail.duration) return null;
  return { label: "Airwallex local " + r.to + " payout requirements", url: net.rail.guideUrl,
    reviewedOn: "2026-12-26", bankFunding: { label: "Airwallex " + r.rail + " collections and bank funding", url: r.funding } };
}
