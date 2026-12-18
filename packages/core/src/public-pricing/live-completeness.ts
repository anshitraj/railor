import type { PriceRow } from "../pricing.js";

/**
 * Matches genuine missing cost components or route blockers in `row.missing`.
 * Generic checkout reminders (e.g. "Confirm funding and delivery method at checkout")
 * do NOT match, because the live public calculator already priced a stated
 * funding and payout rail with an exact exchange rate and fee.
 */
export const CORE_COST_MISSING_RE =
  /\b(transfer fee|wire fee|trading fee|fx margin|exchange rate spread|withdrawal.*rate|vat\b|gst\b|doesn’t publish a fee|doesn't publish a fee|outbound transfer fee|payout fee|payout rail fee|processing fee|partner bank rate|corridor-specific .* fee|route availability|regional local payout fee|explore local .* payout fee|swift charges|settlement rate|conversion spread|per-transfer fee|tiered .* fee)\b/i;

/**
 * First-party public calculators that return an all-in transfer quote (live
 * exchange rate + live or exact published transfer fee + arithmetically
 * verified recipient amount). Rate-only feeds (NALA, PandaRemit, Al Ansari,
 * BookMyForex, Smiles Remit, Bitso, Pangea, Félix Pago) and FX-converter-only
 * widgets (Revolut) are deliberately excluded.
 */
export const COMPLETE_LIVE_PUBLIC_PROVIDERS = new Set([
  "wise",
  "remitly",
  "xoom",
  "sendwave",
  "lemfi",
  "taptap-send",
  "instarem",
  "ria",
  "western-union",
  "transfergo",
  "atlantic-money",
  "singx",
  "koronapay",
  "paysend",
  "moneymatch",
  "aspora",
  "ofx",
  "world-remit",
  "rextie",
  "kambista",
  "remitbee",
  "internetowykantor",
  "dcom",
  "airwallex",
  "orbitremit",
  "walutomat",
]);

export type QuoteCompletenessInput = Pick<
  PriceRow,
  "providerSlug" | "basis" | "recipientAmount" | "feeAmount" | "rate" | "partial" | "costComplete" | "missing" | "profileAssessment"
>;

/**
 * True when a `live_public` row carries an all-in first-party quote (live
 * exchange rate + non-null fee + positive payout) without omitting a core fee,
 * tax, spread, or route availability, and is not marked ineligible for the
 * requested customer profile.
 */
export function isCompleteLivePublicQuote(row: QuoteCompletenessInput): boolean {
  if (row.basis !== "live_public") return false;
  if (row.recipientAmount === null || !(row.recipientAmount > 0)) return false;
  if (row.feeAmount === null || !Number.isFinite(row.feeAmount) || row.feeAmount < 0) return false;
  if (row.rate === null || !Number.isFinite(row.rate) || !(row.rate > 0)) return false;
  if (row.providerSlug === "revolut") return false;
  if (!COMPLETE_LIVE_PUBLIC_PROVIDERS.has(row.providerSlug)) return false;
  if (row.profileAssessment?.status === "not_supported") return false;
  if (row.profileAssessment?.status === "documented" && row.profileAssessment.priceApplicable === false) return false;
  if ((row.missing ?? []).some((m) => CORE_COST_MISSING_RE.test(m))) return false;
  // Wise marks disabled bank quotes and AED balance-only references with `costComplete: false`.
  if (row.providerSlug === "wise" && row.costComplete === false) return false;
  return true;
}

/**
 * True when any quote (exact account quote, complete live public calculator,
 * or complete published schedule) carries a comparable all-in payout that can
 * be ranked fairly without fabricating missing fees or spreads.
 */
export function isActionableCompleteQuote(row: QuoteCompletenessInput): boolean {
  if (row.recipientAmount === null || !(row.recipientAmount > 0)) return false;
  if (row.profileAssessment?.status === "not_supported") return false;
  if (row.profileAssessment?.status === "documented" && row.profileAssessment.priceApplicable === false) return false;
  if (row.basis === "exact") return true;
  if (row.basis === "published" || row.basis === "market_estimate") return !row.partial;
  if (row.basis === "live_public") {
    return row.costComplete === true && !row.partial
      ? true
      : isCompleteLivePublicQuote(row);
  }
  return false;
}
