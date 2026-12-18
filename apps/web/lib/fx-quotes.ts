import type { PriceCheckResult, PriceRow } from "@railor/core";
import { isActionableCompleteQuote } from "@railor/core/live-completeness";
import { providerIdentity } from "./price-display";
import { priceView } from "./price-view";

/** The compact lists separate price evidence from the customer's eligibility. */
export function displayQuotes(result: PriceCheckResult | null, now: number, limit = 3) {
  if (!result) return [];
  const { quotes, estimates } = priceView(result,now);
  const rows: PriceRow[] = [];
  for (const row of [...quotes,...estimates]) {
    if (row.publicOffer || !row.recipientAmount || !Number.isFinite(row.recipientAmount) || row.recipientAmount <= 0 ||
      row.costComplete === false || row.profileAssessment?.status === "not_supported" ||
      (row.profileAssessment?.status === "documented" && row.profileAssessment.priceApplicable === false) ||
      row.webChecks?.some(check => check.state === "contradicted")) continue;
    if (row.basis === "market_estimate") {
      const ref = row.publicComparison;
      if (result.input.context?.profile !== "personal" || !ref || row.costComplete !== true ||
        (result.input.destinationCountry && ref.destinationCountry !== result.input.destinationCountry) ||
        ref.sourceCurrency !== result.input.sourceCurrency || ref.destinationCurrency !== result.input.destinationCurrency ||
        ref.amount !== result.input.amount || (ref.sourceCountry && ref.sourceCountry !== result.input.context.country) ||
        !(Date.parse(ref.freshUntil) > now) || !(Date.parse(row.observedAt) <= now + 60_000) ||
        now - Date.parse(row.observedAt) > 86_400_000) continue;
    } else if (!isActionableCompleteQuote(row)) continue;
    rows.push(row);
  }
  const seen = new Set<string>();
  return rows.sort((a,b) => Number(a.basis === "market_estimate") - Number(b.basis === "market_estimate") ||
    b.recipientAmount! - a.recipientAmount!).filter(row => {
    const id = providerIdentity(row.providerSlug);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0,limit);
}
