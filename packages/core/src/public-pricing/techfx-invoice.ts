import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { shared } from "./shared-cache.js";
import { calculatorPause } from "./calculator-pause.js";

const endpoint = "https://api.techfx.com.br/currencies/current";
const calculator = "https://www.techfx.com.br/como-funciona-recebimentos-internacionais/";
const fees = "https://ajuda.techfx.com.br/pt-BR/articles/10421049-quais-sao-as-taxas-cobradas-pela-techfx";
const ach = "https://ajuda.techfx.com.br/pt-BR/articles/12783347-como-preencher-os-dados-da-techfx-na-mercury-ach";
const productId = "techfx:us-br-supplier-ach";
const validityMs = 600_000;
const pause = calculatorPause();
const rateSchema = z.object({
  iso: z.literal("USD"), value: z.string().regex(/^\d+(?:\.\d+)?$/),
  createdAt: z.string().datetime({ offset: true }),
});

function eligible({ amount, context, sourceCurrency, destinationCurrency, destinationCountry }: PriceCheckInput) {
  return sourceCurrency === "USD" && destinationCurrency === "BRL" && destinationCountry === "BR"
    && context?.country === "US" && context.direction === "send" && context.profile === "business"
    && context.purpose === "services" && (!context.paymentMethod || context.paymentMethod === "local_bank")
    && amount >= 100 && amount <= 10_000 && Math.round(amount * 100) / 100 === amount;
}

// The supplier's calculator applies the 0.5% spread once to the unrounded
// commercial rate and rounds the final bank credit to two decimal places.
const payout = (amount: number, rate: number) => Number((amount * (rate * .995)).toFixed(2));

async function commercialRate(fetcher: typeof fetch) {
  const response = await fetcher(endpoint, {
    headers: { Accept: "application/json" }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3500),
  });
  pause.record(response);
  if (!response.ok) return null;
  const data: unknown = await response.json().catch(() => null);
  if (!Array.isArray(data)) return null;
  const matches = data.filter(entry => entry?.iso === "USD");
  if (matches.length !== 1) return null;
  const result = rateSchema.safeParse(matches[0]);
  if (!result.success) return null;
  return { rate: Number(result.data.value), timestamp: Date.parse(result.data.createdAt) };
}

export async function techFxInvoice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  if (!eligible(input) || pause.active()) return null;
  // The rate is per currency, so no customer information or amounts go upstream.
  const read = () => commercialRate(fetcher);
  const price = cache ? await shared("techfx:commercial:USD", r => r ? 30_000 : 5_000, read, fresh) : await read();
  if (!price) return null;
  const { rate, timestamp } = price;
  const age = now.getTime() - timestamp;
  if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(age) || age < -60_000 || age >= validityMs) return null;
  const observedAt = new Date(timestamp).toISOString();
  const { amount } = input;
  const recipientAmount = payout(amount, rate);
  if (!Number.isFinite(recipientAmount) || recipientAmount <= 0) return null;
  return {
    providerSlug: "techfx", providerName: "TechFX · Brazilian supplier invoice",
    product: { id: productId, label: "TechFX · ACH payment to a Brazilian service exporter" },
    senderCountry: "US", basis: "published", side: "payer", partial: false, totalCostPct: null, delivery: null,
    optionScope: { from: "USD", to: "BRL", amount, profile: "business", selection: "published_band" },
    fundingLabel: "ACH", paymentMethods: ["local_bank"],
    source: { label: "TechFX service export calculator", url: calculator },
    rateSource: { label: "TechFX commercial exchange rate", url: endpoint, observedAt },
    observedAt, expiresAt: new Date(timestamp + validityMs).toISOString(),
    feeAmount: amount * .005, feeCurrency: "USD", rate, recipientAmount,
    feeBreakdown: "0.5% conversion spread, shown as a USD equivalent. No fixed TechFX fee.",
    taxIncluded: true, taxNote: "0% IOF for eligible direct service export receipts.",
    notes: [
      "The Brazilian supplier must have a TechFX business account and provide USD ACH details. Pay the invoice directly from your US business bank account.",
      "Calculated at the current TechFX commercial rate. The supplier receives BRL at the rate when converted. Your bank may charge separately.",
    ],
  };
}

export function techFxInvoiceEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const scope = row.optionScope;
  if (!eligible(input) || row.providerSlug !== "techfx" || row.product?.id !== productId ||
      row.senderCountry !== "US" || row.basis !== "published" || row.side !== "payer" ||
      row.source.url !== calculator || row.rateSource?.url !== endpoint || row.rateSource.observedAt !== row.observedAt ||
      !row.observedAt || !row.expiresAt || Date.parse(row.expiresAt) - Date.parse(row.observedAt) !== validityMs ||
      scope?.from !== "USD" || scope.to !== "BRL" || scope.amount !== input.amount ||
      scope.profile !== "business" || scope.selection !== "published_band" ||
      row.fundingLabel !== "ACH" || row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank" ||
      row.partial || row.reportedDiscount || row.publicOffer || !row.taxIncluded ||
      row.feeCurrency !== "USD" || row.feeAmount !== input.amount * .005 ||
      !row.rate || !Number.isFinite(row.rate) || row.rate <= 0 || !row.recipientAmount ||
      !Number.isFinite(row.recipientAmount) || row.recipientAmount !== payout(input.amount, row.rate)) return null;
  return {
    label: "TechFX service export fees and IOF", url: fees, reviewedOn: "2026-12-25",
    bankFunding: { label: "TechFX local USD ACH instructions", url: ach },
  };
}
