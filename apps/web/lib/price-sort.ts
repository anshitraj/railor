import type { PriceRow } from "@railor/core";
import { demoteCashFirst, hasPromotion, providerIdentity } from "./price-display";
import { deliveryWindow } from "./delivery-window";
import { isWireQuote, type WireQuote } from "./bank-tt";
import { recommendedPriceRows } from "./price-recommendations";
import { isUnquotedFxSpread } from "./fee-level";

export type PriceSortMode = "cheapest" | "fastest" | "lowest_fee" | "recommended" | "name";

export function deliveryMinutes(label: string | null | undefined): number {
  const window = deliveryWindow(label);
  // Sorting buckets only. Don't turn qualitative labels into delivery promises.
  if (window?.label === "Minutes") return 59.99;
  if (window?.label === "Hours") return 1439.99;
  return window?.minutes ?? Infinity;
}

/**
 * True percentage cost vs mid-market for ANY priced provider (including live
 * public calculators whose `totalCostPct` is left null because `partial` is true).
 * Lower is cheaper; negative means a promotional rate beats mid-market.
 */
export function effectiveCostPct(quote: PriceRow | undefined, amount: number, referenceRate: number | null | undefined): number {
  if (!quote || quote.recipientAmount == null) return Number.POSITIVE_INFINITY;
  if (quote.totalCostPct != null && Number.isFinite(quote.totalCostPct)) return quote.totalCostPct;
  if (referenceRate && referenceRate > 0 && amount > 0) {
    return (1 - quote.recipientAmount / (amount * referenceRate)) * 100;
  }
  return Number.POSITIVE_INFINITY;
}

export interface SortablePriceEntry {
  providerSlug: string;
  providerName: string;
  quote?: PriceRow;
}

/** Partial published schedules omit the provider's FX spread and must rank behind live/complete quotes. */
export function isPartialPublishedReference(
  row: { basis?: string | null; partial?: boolean | null } | null | undefined,
): boolean {
  return Boolean(row && row.basis === "published" && row.partial);
}

/** FX-converter-only live observations omit outbound transfer fees and must rank behind transfer quotes. */
export function isFxOnlyReference(
  row: { providerSlug?: string | null; basis?: string | null; partial?: boolean | null } | null | undefined,
): boolean {
  return Boolean(row && row.providerSlug === "revolut" && row.basis === "live_public" && row.partial);
}

/** Rate-only quotes omit `feeAmount`, so `recipientAmount` is before upfront transfer fees. */
export function hasMissingFee(
  row: { feeAmount?: number | null; recipientAmount?: number | null } | null | undefined,
): boolean {
  return Boolean(row && row.recipientAmount != null && (row.feeAmount == null || !Number.isFinite(row.feeAmount) || row.feeAmount < 0));
}

export function sortPriceEntries<T extends SortablePriceEntry>(
  entries: T[],
  options: {
    sort: PriceSortMode;
    amount: number;
    from?: string;
    to?: string;
    referenceRate?: number | null;
    comparable?: (row: PriceRow) => boolean;
    deliveryFor?: (entry: T) => string | null;
    activePromotions?: ReadonlySet<string>;
  },
): T[] {
  const { sort, deliveryFor, activePromotions } = options;
  const from = options.from?.toUpperCase();
  const to = options.to?.toUpperCase();
  const reference = options.referenceRate;
  const keyed = entries.map(entry => {
    const row = entry.quote;
    const wire = row && isWireQuote(row) ? row : null;
    const hasPayout = row?.recipientAmount != null && Number.isFinite(row.recipientAmount);
    const currency = row?.feeCurrency?.trim().toUpperCase() || from;
    const stated = row?.feeAmount;
    // Compare amounts in the same unit. A blank fee or unquoted spread is not a free transfer.
    const knownFee = stated != null && Number.isFinite(stated) && stated >= 0 &&
      (wire ? wire.bank.net != null : !isUnquotedFxSpread(row) && !isFxOnlyReference(row));
    const convert = currency === to && reference && Number.isFinite(reference) && reference > 0;
    const foreign = from && currency !== from && stated !== 0;
    const sourceFee = knownFee && foreign && convert ? stated / reference : stated;
    const referenceTier = (sort === "cheapest" || sort === "recommended") && row && options.comparable
      ? Number(!options.comparable(row))
      : isPartialPublishedReference(row) ? 2 : Number(isFxOnlyReference(row) || hasMissingFee(row));
    const delivery = deliveryFor ? deliveryFor(entry) : row?.delivery;
    return {
      entry,
      unpriced: Number(!hasPayout),
      payout: hasPayout ? row.recipientAmount! : -Infinity,
      feeGroup: !knownFee ? 2 : foreign && !convert ? 1 : 0,
      currency,
      fee: knownFee ? sourceFee ?? Infinity : Infinity,
      speed: deliveryMinutes(delivery),
      // References can describe an actual fee or time, but cannot win on a gross payout.
      reference: referenceTier,
      promoted: Number(hasPayout && activePromotions?.has(providerIdentity(entry.providerSlug)) === true),
    };
  });
  keyed.sort((a, b) => {
    const name = a.entry.providerName.localeCompare(b.entry.providerName);
    if (sort === "name") return name;
    if (a.unpriced !== b.unpriced) return a.unpriced - b.unpriced;
    if (sort === "recommended") return a.reference - b.reference || b.promoted - a.promoted;
    const payout = b.payout - a.payout;
    const fee = a.feeGroup - b.feeGroup || (a.feeGroup === 1 && a.currency !== b.currency
      ? (a.currency ?? "").localeCompare(b.currency ?? "") : a.fee - b.fee);
    const speed = a.speed - b.speed;
    if (sort === "fastest") return speed || a.reference - b.reference || payout || fee || name;
    if (sort === "lowest_fee") return fee || a.reference - b.reference || payout || speed || name;
    // A promotional or before-fee amount cannot displace a regular payout.
    return a.reference - b.reference || payout || fee || speed || name;
  });
  const ordered = keyed.map(item => item.entry);
  return (sort === "cheapest" && !options.comparable) || sort === "recommended"
    ? demoteCashFirst(ordered, entry => entry.quote?.recipientAmount != null)
    : ordered;
}

export function filterProviderPrices(
  rows: PriceRow[],
  wires: WireQuote[],
  options: {
    query: string;
    basis: string;
    sort: PriceSortMode;
    best: PriceRow | null;
    from: string;
    to: string;
    amount: number;
    referenceRate?: number | null;
    activePromotions?: ReadonlySet<string>;
    deliveryFor: (quote: PriceRow) => string | null;
    comparable: (quote: PriceRow) => boolean;
  },
) {
  const { query, basis, sort, best, deliveryFor } = options;
  const normalize = (value: string) => value.toLowerCase().replace(/[\s._·/-]+/g, "");
  const term = normalize(query);
  const matches = (row: PriceRow) => !term || [row.providerName, row.providerSlug, row.fundingLabel, row.product?.label]
    .some(value => value && normalize(value).includes(term));
  const priced = rows.filter(row => {
    if (!Number.isFinite(row.recipientAmount) || !matches(row)) return false;
    if (basis === "live") return (row.basis === "exact" || row.basis === "live_public") && options.comparable(row);
    if (basis === "offers") return hasPromotion(row);
    if (basis === "references") return !hasPromotion(row) && !options.comparable(row);
    return basis === "all" || basis === "providers" || row.basis === basis;
  });
  const ordered = sort === "recommended" ? recommendedPriceRows(priced, best && priced.includes(best) ? best : null) : priced;
  const banks = basis === "all" || basis === "banks" ? wires.filter(matches) : [];
  const entries = ordered.map(quote => ({ providerSlug: quote.providerSlug, providerName: quote.providerName, quote }));
  const sorted = sortPriceEntries(entries, {
    ...options,
    deliveryFor: entry => isWireQuote(entry.quote) ? null : deliveryFor(entry.quote),
  }).map(entry => entry.quote);
  // SWIFT buying rates never compete with end-to-end transfer prices.
  banks.sort((a, b) => Number(a.older) - Number(b.older)
    || b.bank.latest.rate - a.bank.latest.rate || a.providerName.localeCompare(b.providerName));
  return [...sorted, ...banks];
}
