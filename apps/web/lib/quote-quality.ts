import type { PriceRow } from "@railor/core";
import { providerIdentity } from "./price-display";

const DAY_MS = 86_400_000;

/** A schedule's verification date can predate today's rate. Check the separate FX timestamp. */
export function staleQuote(row: PriceRow, now: number): boolean {
  if (row.expiresAt && !(Date.parse(row.expiresAt) > now)) return true;
  if (row.publicOffer && !(Date.parse(row.publicOffer.displayUntil) > now)) return true;
  if (row.publicComparison && !(Date.parse(row.publicComparison.freshUntil) > now)) return true;
  const stale = (timestamp: string) => {
    const time = Date.parse(timestamp);
    return !Number.isFinite(time) || time > now + 60_000 || now - time >= DAY_MS;
  };
  return (row.basis === "live_public" && stale(row.observedAt))
    || (row.rateSource !== undefined && stale(row.rateSource.observedAt));
}

export function validPayout(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

export function knownFee(row: PriceRow): boolean {
  return row.feeAmount !== null && Number.isFinite(row.feeAmount) && row.feeAmount >= 0;
}

/** Count providers, not products. Use the same conservative denominator for monitoring and analytics. */
export function countCompleteProviders(rows: readonly PriceRow[], now = Date.now()): number {
  const providers = new Set<string>();
  for (const row of rows) {
    if (row.basis === "market_estimate" || row.publicOffer || row.partial || row.costComplete === false
      || row.profileAssessment?.status === "not_supported" || row.profileAssessment?.priceApplicable === false
      || row.webChecks?.some(check => check.state === "contradicted")
      || !validPayout(row.recipientAmount) || !knownFee(row) || staleQuote(row, now)) continue;
    providers.add(providerIdentity(row.providerSlug));
  }
  return providers.size;
}
