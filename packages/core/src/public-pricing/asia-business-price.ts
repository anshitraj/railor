import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";

const endpoint = "https://rsc.wallex.asia/api/conversion-rate";
const fees = "https://help.wallex.asia/how-much-does-wallex-charge-in-fees";
const funding = "https://help.wallex.asia/hubfs/Wallex%20Terms%20%26%20Conditions%202024.pdf#page=9";
const pause = calculatorPause();
const destinations = new Map([["MYR", "MY"], ["PHP", "PH"], ["IDR", "ID"], ["INR", "IN"]]);
const cents = (n: number) => Math.round(n * 100) / 100;

// Wallex Singapore's business calculator takes a beneficiary bank country.
// Always request the local country explicitly. No USD wires or cross-payouts.
// https://help.wallex.asia/route-to-payment
function routeFor(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry: country, amount, context } = input;
  if (sourceCurrency !== "SGD" || !country || destinations.get(to) !== country ||
      context?.country !== "SG" || context.profile !== "business" || context.direction !== "send" ||
      context.purpose !== "services" || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      amount < 100 || amount > 1_000 || cents(amount) !== amount) return null;
  return { to, country, id: "wallex:sg-" + country.toLowerCase() + "-business-bank",
    page: "https://www.wallex.asia/en-sg/currency-conversion?from=SGD&to=" + to };
}

const positive = z.number().finite().positive();
const zero = z.literal(0);
const quote = z.object({
  currencyPair: z.string(), fixedSide: z.literal("sell"), clientSellCurrency: z.literal("SGD"),
  clientBuyCurrency: z.string(), clientSellAmount: positive, clientBuyAmount: positive,
  totalAmountOrigin: positive, totalAmount: positive, paymentFee: positive, totalFee: positive,
  clientRate: positive, midMarketRate: positive, conversionFee: zero, conversionFeeRate: zero,
  ourSurchargeAmount: zero, ourSurchargeRate: zero, expiresAt: z.string().datetime(),
  sla: z.object({ type: z.enum(["TOD", "TOM"]), date: z.string().datetime() }),
  promotion: z.null().optional(), discount: z.null().optional(), tax: zero.nullish(),
});

function matchesDeposit(to: string, principal: number, rate: number, payout: number) {
  const whole = to === "IDR";
  return principal > 0 && rate > 0 && payout > 0 && (whole ? Number.isInteger(payout) : cents(payout) === payout)
    && Math.abs(rate * principal - payout) <= (whole ? .500001 : .005001);
}

export async function wallexBusinessPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const route = routeFor(input);
  if (!route || pause.active()) return null;
  const { to, country, id, page } = route;
  const signal = AbortSignal.timeout(5_000);
  async function price(principal: number) {
    if (signal.aborted || pause.active()) return null;
    const response = await fetcher(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sellCurrency: "SGD", buyCurrency: to, amount: principal,
        fixedSide: "sell", beneficiaryBankCountryCode: country }),
    });
    pause.record(response);
    if (!response.ok) return null;
    const parsed = quote.safeParse(await response.json());
    if (!parsed.success) return null;
    const q = parsed.data;
    if (q.clientBuyCurrency !== to || q.currencyPair !== "SGD" + to || q.clientSellAmount !== principal ||
        q.totalAmountOrigin !== principal || q.paymentFee !== q.totalFee || cents(q.totalFee) !== q.totalFee ||
        q.totalAmount !== cents(principal + q.totalFee) || Date.parse(q.expiresAt) <= now.getTime() ||
        !matchesDeposit(to, principal, q.clientRate, q.clientBuyAmount) ||
        Math.abs(q.clientRate / q.midMarketRate - 1) > .05) return null;
    return q;
  }
  try {
    // The published calculator adds its payment fee on top of the sell amount.
    // Price the remaining principal again. Never rescale its initial deposit.
    const gross = await price(input.amount);
    if (!gross || gross.totalFee >= input.amount) return null;
    const net = await price(cents(input.amount - gross.totalFee));
    if (!net || net.totalFee !== gross.totalFee || net.totalAmount !== input.amount ||
        net.clientBuyAmount >= gross.clientBuyAmount) return null;
    const expires = Math.min(now.getTime() + 300_000, Date.parse(net.expiresAt), Date.parse(gross.expiresAt));
    return {
      providerSlug: "wallex", providerName: "Wallex", product: { id, label: "Wallex Singapore · Business bank payment" },
      senderCountry: "SG", side: "payer", basis: "live_public", partial: true,
      optionScope: { from: "SGD", to, profile: "business", amount: input.amount },
      observedMethods: { payIn: "", payOut: "Bank deposit" }, fundingLabel: "Bank transfer",
      paymentMethods: ["local_bank", "transfer_service"], feeCurrency: "SGD", feeAmount: net.totalFee,
      rate: net.clientRate, recipientAmount: net.clientBuyAmount, totalCostPct: null,
      source: { url: page, label: "Wallex Singapore business calculator" },
      observedAt: now.toISOString(), expiresAt: new Date(expires).toISOString(),
      delivery: net.sla.type === "TOD" ? "Same business day" : "1 business day",
      notes: ["Fund from your Singapore company bank account for a domestic-currency bank payment. The public rate is indicative until booking.",
        "Delivery starts after cleared funds and approval. Cutoffs and holidays may extend it."],
    };
  } catch { return null; }
}

export function wallexBusinessEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const route = routeFor(input);
  const scope = row.optionScope;
  if (!route || row.providerSlug !== "wallex" || row.basis !== "live_public" || row.side !== "payer" ||
      row.product?.id !== route.id || row.senderCountry !== "SG" || row.source.url !== route.page ||
      scope?.profile !== "business" || scope.amount !== input.amount || scope.from !== "SGD" || scope.to !== route.to ||
      row.feeCurrency !== "SGD" || !row.feeAmount || row.feeAmount <= 0 || cents(row.feeAmount) !== row.feeAmount ||
      !row.rate || !row.recipientAmount || !matchesDeposit(route.to, cents(input.amount - row.feeAmount), row.rate, row.recipientAmount) ||
      row.observedMethods?.payIn !== "" || row.observedMethods.payOut !== "Bank deposit" ||
      row.fundingLabel !== "Bank transfer" || !row.paymentMethods?.includes("local_bank") ||
      !row.expiresAt || row.publicOffer || row.reportedDiscount) return null;
  return { label: "Wallex calculator fees and rates", url: fees, reviewedOn: "2026-12-25",
    bankFunding: { label: "Wallex Singapore company bank funding terms", url: funding } };
}
