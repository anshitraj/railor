import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const calculator = "https://altitude.xyz/business-fx-payments";
const help = "https://support.altitude.xyz/en/articles/";
const fees = help + "12417509-altitude-pricing-and-fees";
const funding = help + "12461657-receive-funds";
const pause = calculatorPause();
// A short-lived calculation from the public board, never a locked account quote.
const lifetime = 180_000;
const routes = {
  MXN: { country: "MX", method: "SPEI", minimum: 100, bps: 40, detail: "the supplier’s 18-digit CLABE",
    guide: "17060397-send-an-mxn-payment-via-spei" },
  BRL: { country: "BR", method: "Pix", minimum: 25, bps: 40, detail: "a Pix key for the supplier’s bank account",
    guide: "17060408-send-a-brl-payment-via-pix" },
  COP: { country: "CO", method: "Bre-B", minimum: 20_000, bps: 60, detail: "a Bre-B key for the supplier’s bank account",
    guide: "17060421-send-a-cop-payment-via-bre-b-or-bank-transfer" },
} as const;

function route({ sourceCurrency, destinationCurrency, destinationCountry, context, amount }: PriceCheckInput) {
  if (sourceCurrency !== "USD" || !Object.hasOwn(routes, destinationCurrency) ||
      context?.country !== "US" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || (context.paymentMethod && context.paymentMethod !== "local_bank") ||
      !(amount >= 100 && amount <= 10_000) || Math.round(amount * 100) / 100 !== amount) return null;
  const to = destinationCurrency as keyof typeof routes;
  const market = routes[to];
  if (destinationCountry !== market.country) return null;
  return { ...market, to, amount, id: "altitude:us-" + market.country.toLowerCase() + "-ach",
    fee: amount * market.bps / 10_000 };
}

const positive = z.number().finite().positive();
const board = z.object({
  rate: positive, mid: positive, markupBps: z.number().int(), asOf: z.string().datetime({ offset: true }),
}).strict();

async function read(to: keyof typeof routes, fetcher: typeof fetch) {
  // Only the payout currency is sent. The public calculator prices USD payments
  // at one customer rate for any amount, with no separate local payment fee.
  const url = "https://altitude.xyz/api/fx-rate?to=" + to;
  const response = await fetcher(url, { headers: { Accept: "application/json" }, redirect: "error",
    cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(3_500) });
  pause.record(response);
  if (response.status !== 200 || (response.url && response.url !== url) ||
      !/^application\/json\b/i.test(response.headers.get("content-type") ?? "") ||
      Number(response.headers.get("content-length")) > 2_048) return null;
  const data = await response.text();
  if (data.length > 2_048) return null;
  const result = board.safeParse(JSON.parse(data));
  if (!result.success) return null;
  const { mid, rate, markupBps } = result.data;
  return markupBps === routes[to].bps && Math.abs(rate / mid - (1 - markupBps / 10_000)) < 1e-9
    ? result.data : null;
}

function credit(r: NonNullable<ReturnType<typeof route>>, rate: number) {
  // Use the provider's customer rate once, including its conversion cost.
  const cents = Math.round(r.amount * rate * 100);
  // Above this amount the provider changes Bre-B to an ordinary bank transfer.
  if (!Number.isSafeInteger(cents) || cents < r.minimum * 100 ||
      (r.to === "COP" && cents > 11_552_000 * 100)) return null;
  return cents / 100;
}

export async function altitudeBusinessPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const r = route(input);
  if (!r || pause.active()) return null;
  const load = () => read(r.to, fetcher).catch(() => null);
  const price = cache ? await shared("altitude:USD:" + r.to, p => p ? 30_000 : 5_000, load, fresh) : await load();
  if (!price || pause.denied()) return null;
  const time = Date.parse(price.asOf);
  const age = now.getTime() - time;
  if (!Number.isFinite(age) || age < -5_000 || age >= lifetime) return null;
  const recipientAmount = credit(r, price.rate);
  if (recipientAmount === null) return null;
  const markup = r.bps / 100 + "% FX markup";
  return {
    providerSlug: "altitude", providerName: "Altitude",
    product: { id: r.id, label: "Altitude Business · ACH to " + r.method },
    senderCountry: "US", side: "payer", basis: "published", partial: false,
    source: { label: "Altitude " + r.method + " payment terms", url: help + r.guide },
    rateSource: { label: "Altitude business FX calculator", url: calculator, observedAt: price.asOf },
    observedAt: price.asOf, expiresAt: new Date(time + lifetime).toISOString(),
    rate: price.rate, recipientAmount, totalCostPct: null, delivery: null,
    // ACH is documented separately. The calculator does not select a deposit method.
    publishedMethods: { payIn: "ACH", payOut: "Bank deposit" },
    fundingLabel: "ACH", paymentMethods: ["local_bank"],
    optionScope: { from: "USD", to: r.to, amount: r.amount, profile: "business", selection: "published_band" },
    feeAmount: r.fee, feeCurrency: "USD", feeItems: [{ label: markup, amount: r.fee, includedInRate: true }],
    feeBreakdown: markup + " included in the rate. Altitude charges no separate ACH deposit or local transfer fee.",
    taxIncluded: null,
    taxNote: "Altitude quotes the bank credit. It does not itemize local taxes. Confirm any separate tax obligations.",
    receipt: "Payment confirmation PDF with rate and fee.",
    notes: [
      "Requires an approved US business account with ACH enabled. New York addresses and some ownership locations are restricted.",
      "Fund by ACH. Altitude converts USD to a self-custodied USDC balance at 1:1. The supplier receives local currency at a bank.",
      "Use " + r.detail + ". The rate can change until you send. Your bank may charge separately.",
      r.method + " usually arrives within 30 minutes after approval. ACH funding and compliance checks take additional time.",
    ],
  };
}

export function altitudeBusinessEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const r = route(input), scope = row.optionScope;
  if (!r || row.providerSlug !== "altitude" || row.product?.id !== r.id ||
      row.senderCountry !== "US" || row.side !== "payer" || row.basis !== "published" || row.partial ||
      row.source.url !== help + r.guide || row.rateSource?.url !== calculator || row.rateSource.observedAt !== row.observedAt ||
      Date.parse(row.expiresAt ?? "") - Date.parse(row.observedAt) !== lifetime ||
      scope?.selection !== "published_band" || scope.profile !== "business" || scope.amount !== r.amount ||
      scope.from !== "USD" || scope.to !== r.to || row.fundingLabel !== "ACH" ||
      row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank" ||
      row.publishedMethods?.payIn !== "ACH" || row.publishedMethods.payOut !== "Bank deposit" ||
      row.observedMethods ||
      row.publicOffer || row.reportedDiscount || row.feeCurrency !== "USD" || row.feeAmount !== r.fee ||
      row.feeItems?.length !== 1 || !row.feeItems[0]?.includedInRate || row.feeItems[0].amount !== r.fee ||
      !row.rate || !row.recipientAmount || credit(r, row.rate) !== row.recipientAmount) return null;
  return {
    label: "Altitude local payment fees", url: fees, reviewedOn: "2026-12-26",
    bankFunding: { label: "Altitude USD funding and conversion", url: funding },
  };
}
