import type { PriceCheckResult } from "@railor/core";
import { feeEstimate, fxScenario, localEstimates, swiftEstimates, type Estimate, type FxScenario } from "@railor/core/business-estimates";
import { comparisonOptions, selectableFees } from "./comparison-options";
import { matchesComparison, type QuoteInput } from "./provider-quote";
import { comparisonView, currentReference, isComparablePayout } from "./price-view";
import { hasPromotion } from "./price-display";
import type { TTBank } from "./bank-tt";

type IndiaSheet = { currency: "USD" | "GBP"; banks: readonly Pick<TTBank, "slug" | "latest">[] };
export type EstimateRequest = { result: PriceCheckResult; input: QuoteInput; indiaSheet?: IndiaSheet };
export type BankBoard = { slug: string; date: string; time: string | null; rate: number; source: { url: string } };

export function boardTime(board: Pick<BankBoard, "date" | "time">, utcOffsetMinutes = 240) {
  const match = board.time?.match(/^(0?[1-9]|1[0-2]):([0-5]\d) (AM|PM)$/);
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(board.date)) return NaN;
  const hour = Number(match[1]) % 12 + (match[3] === "PM" ? 12 : 0);
  const date = Date.parse(board.date);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== board.date) return NaN;
  return date + (hour * 60 + Number(match[2]) - utcOffsetMinutes) * 60_000;
}

// The bank has to perform the exchange. A remittance from a foreign
// currency balance, an import bill or an advance carries different charges.
// For eligible non-trade services up to INR 100,000 both percentage fees
// stay at their minimum, even before subtracting SWIFT from the budget.
const indiaWires = [
  {
    slug: "bank-of-baroda", name: "Bank of Baroda", minimum: 500,
    rateUrl: "https://bankofbaroda.bank.in/business-banking/treasury/forex-card-rates",
    feesUrl: "https://bankofbaroda.bank.in/interest-rate-and-service-charges/service-charges",
    terms: "Non-individual account outside Large Corporate and C & IC. The bank earns the FX margin. Fee items 48 and 79 apply.",
  },
  {
    slug: "indian-overseas-bank", name: "Indian Overseas Bank", minimum: 250,
    rateUrl: "https://www.iob.bank.in/en/forex",
    feesUrl: "https://www.iob.bank.in/documents/d/guest/Service-Charges-for-Foreign-Exchange-Transactions-01012025",
    terms: "Standard outward remittance under sections 12.1 and 18.1.",
  },
] as const;
const sheetLifetime = 72 * 60 * 60 * 1000;

function indiaServiceWires(input: PriceCheckResult["input"], sheet: IndiaSheet, mid: number, now: number): Estimate[] {
  const { context, sourceCurrency: from, destinationCurrency: to, destinationCountry: country, amount } = input;
  if (from !== "INR" || sheet.currency !== to || !(to === "USD" && country === "US" || to === "GBP" && country === "GB") ||
      context?.country !== "IN" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || context.paymentMethod || !(amount >= 5_000 && amount <= 100_000) ||
      Math.round(amount * 100) / 100 !== amount) return [];
  return indiaWires.flatMap((bank): Estimate[] => {
    const matches = sheet.banks.filter(b => b.slug === bank.slug);
    if (matches.length !== 1) return [];
    const row = matches[0]!.latest;
    const sell = row.sellingRate;
    if (row.source?.url !== bank.rateUrl || !sell || !Number.isFinite(sell) ||
        !(row.rate > 0 && row.rate <= sell && sell / row.rate < 1.3)) return [];
    const at = boardTime(row, 330);
    const rate = 1 / sell;
    if (!(at <= now && now < at + sheetLifetime) || Math.abs(rate / mid - 1) > .05) return [];
    const charge = bank.minimum + 500; // One SWIFT payment message
    const paise = Math.round(amount * 100) - charge * 100;
    const principal = paise / 100;
    const value = Math.floor(paise / sell) / 100;
    if (!Number.isFinite(value) || value <= 0) return [];
    return [{
      slug: bank.slug, name: bank.name, plan: "Before tax", charge, principal, rate, value,
      at: new Date(at).toISOString(), sourceDate: row.date, expiresAt: new Date(at + sheetLifetime).toISOString(),
      rateLabel: bank.name + " TT selling rate", feesUrl: bank.feesUrl, routeUrl: bank.rateUrl,
      note: "Assumes a non-trade service wire, excluding import bills and advances. Includes ₹" + bank.minimum +
        " remittance and ₹500 for one SWIFT message. " + bank.terms +
        " GST, intermediary charges and receiving bank fees are extra. The bank confirms the final rate.",
    }];
  });
}

export function businessEstimates(request: EstimateRequest, now: number, board?: BankBoard): Estimate[] {
  return businessCalculations(request, now, board).estimates;
}

export function businessCalculations({ input, result, indiaSheet }: EstimateRequest, now: number, board?: BankBoard, markup = 1) {
  const estimates: Estimate[] = [];
  const scenarios: FxScenario[] = [];
  const output = { estimates, scenarios };
  if (input.profile !== "business" || input.direction !== "send" || input.method !== "any" ||
      !matchesComparison(result, input)) return output;
  const choices = comparisonOptions(result, input, now);
  if (choices.filter(isComparablePayout).length >= 2) return output;
  const reference = currentReference(result.reference, now);
  if (reference && indiaSheet) estimates.push(...indiaServiceWires(result.input, indiaSheet, reference.rate, now));
  const supplier = result.supplierEstimate;
  if (reference && supplier?.slug === "decaf" && supplier.from === input.from && supplier.to === input.to &&
      supplier.amount === result.input.amount && Date.parse(supplier.at) <= now && now < Date.parse(supplier.expiresAt) &&
      Math.abs(supplier.rate / reference.rate - 1) <= .05) estimates.push(supplier);
  const fees = selectableFees(result, input, now, choices);
  if (reference && input.from === "MYR" && input.to === "AED") {
    // MoneyMatch's fee is visible on Prices but does not qualify for the
    // provider selector. Keep the tax example separate on both pages.
    const row = comparisonView(result, now).quotes.find(r => r.providerSlug === "moneymatch");
    if (row && row.profileAssessment?.status === "unconfirmed" && !hasPromotion(row) && !row.publicComparison &&
        row.rate && Math.abs(row.rate / reference.rate - 1) <= .05 && Date.parse(row.expiresAt ?? "") > now &&
        Date.parse(row.observedAt) <= now && now - Date.parse(row.observedAt) < 300_000) {
      estimates.push(...localEstimates(result.input, row));
    }
  }
  for (const row of choices) {
    if ((row.providerSlug === "airwallex" || row.providerSlug === "onepip") && Date.parse(row.expiresAt ?? "") > now &&
        now - Date.parse(row.observedAt) < 300_000) {
      estimates.push(...localEstimates(result.input, row), ...swiftEstimates(result.input, row));
    }
  }
  for (const fee of fees) {
    if (fee.providerSlug === "ruya") {
      if (input.from !== "AED" || input.to !== "INR" || !board || board.slug !== "ruya" ||
          board.source.url !== fee.source?.url || !(board.rate > 0)) continue;
      const issued = boardTime(board);
      if (!(issued <= now && now - issued < 86_400_000)) continue;
      // The sell column of the bank API is expressed as AED per INR.
      const value = feeEstimate(result.input, fee, { rate: 1 / board.rate, label: "ruya · Zand sell rate",
        at: new Date(issued).toISOString() }, true);
      if (value) estimates.push(value);
    } else if (reference) {
      const basis = { rate: reference.rate, label: "Benchmark · " + reference.source, at: reference.observedAt };
      const value = feeEstimate(result.input, fee, basis);
      if (value) estimates.push(value);
      else {
        const scenario = fxScenario(result.input, fee, basis, markup);
        if (scenario) scenarios.push(scenario);
      }
    }
  }
  return output;
}
