import type { PriceCheckResult } from "@railor/core";
import { feeEstimate, fxScenario, localEstimates, swiftEstimates, type Estimate, type FxScenario } from "@railor/core/business-estimates";
import { comparisonOptions, selectableFees } from "./comparison-options";
import { matchesComparison, type QuoteInput } from "./provider-quote";
import { comparisonView, currentReference, isComparablePayout } from "./price-view";
import { hasPromotion } from "./price-display";

export type EstimateRequest = { result: PriceCheckResult; input: QuoteInput };
export type BankBoard = { slug: string; date: string; time: string | null; rate: number; source: { url: string } };

export function boardTime(board: BankBoard) {
  const match = board.time?.match(/^(0?[1-9]|1[0-2]):([0-5]\d) (AM|PM)$/);
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(board.date)) return NaN;
  const hour = Number(match[1]) % 12 + (match[3] === "PM" ? 12 : 0);
  const date = Date.parse(board.date);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== board.date) return NaN;
  return date + ((hour - 4) * 60 + Number(match[2])) * 60_000;
}

export function businessEstimates(request: EstimateRequest, now: number, board?: BankBoard): Estimate[] {
  return businessCalculations(request, now, board).estimates;
}

export function businessCalculations({ input, result }: EstimateRequest, now: number, board?: BankBoard, markup = 1) {
  const estimates: Estimate[] = [];
  const scenarios: FxScenario[] = [];
  const output = { estimates, scenarios };
  if (input.profile !== "business" || input.direction !== "send" || input.method !== "any" ||
      !matchesComparison(result, input)) return output;
  const choices = comparisonOptions(result, input, now);
  if (choices.filter(isComparablePayout).length >= 2) return output;
  const reference = currentReference(result.reference, now);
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
