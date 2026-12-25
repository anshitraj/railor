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
  "alaan",
  "globalwebpay",
  "xflow",
  "gmo-aozora",
  "currencyfair",
  "wallex",
  "walutomat",
]);

export type QuoteCompletenessInput = Pick<
  PriceRow,
  "providerSlug" | "basis" | "recipientAmount" | "feeAmount" | "rate" | "partial" | "costComplete" | "missing" | "profileAssessment" | "webChecks"
>;

function validPayout(row: QuoteCompletenessInput): boolean {
  return row.recipientAmount !== null && Number.isFinite(row.recipientAmount) && row.recipientAmount > 0
    && row.profileAssessment?.status !== "not_supported"
    && !(row.profileAssessment?.status === "documented" && !row.profileAssessment.priceApplicable)
    && !row.webChecks?.some(check => check.state === "contradicted");
}

function validLiveCosts(row: QuoteCompletenessInput): boolean {
  return row.feeAmount !== null && Number.isFinite(row.feeAmount) && row.feeAmount >= 0
    && row.rate !== null && Number.isFinite(row.rate) && row.rate > 0
    && row.providerSlug !== "revolut"
    && !row.missing?.some(m => CORE_COST_MISSING_RE.test(m));
}

/**
 * True when a `live_public` row carries an all-in first-party quote (live
 * exchange rate + non-null fee + positive payout) without omitting a core fee,
 * tax, spread, or route availability, and is not marked ineligible for the
 * requested customer profile.
 */
export function isCompleteLivePublicQuote(row: QuoteCompletenessInput): boolean {
  // Older Xoom snapshots used partial for account eligibility, and their
  // product evidence remains readable. They still cannot be ranked as prices.
  const legacyXoom = row.providerSlug === "xoom" && row.partial;
  return row.basis === "live_public" && (row.costComplete !== false || legacyXoom)
    && COMPLETE_LIVE_PUBLIC_PROVIDERS.has(row.providerSlug)
    && validPayout(row) && validLiveCosts(row);
}

/**
 * True when any quote (exact account quote, complete live public calculator,
 * or complete published schedule) carries a comparable all-in payout that can
 * be ranked fairly without fabricating missing fees or spreads.
 */
export function isActionableCompleteQuote(row: QuoteCompletenessInput): boolean {
  if (row.costComplete === false || !validPayout(row)) return false;
  if (row.basis === "exact" || row.basis === "published" || row.basis === "market_estimate") return !row.partial;
  if (row.basis === "live_public") {
    return validLiveCosts(row) && ((row.costComplete === true && !row.partial)
      || COMPLETE_LIVE_PUBLIC_PROVIDERS.has(row.providerSlug));
  }
  return false;
}
