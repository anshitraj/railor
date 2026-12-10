import type { PriceRow } from "@railor/core";
import { demoteCashFirst, providerIdentity } from "./price-display";

export type PriceSortMode = "cheapest" | "fastest" | "lowest_fee" | "recommended" | "name";

/**
 * Parses human-readable delivery labels ("Instant", "in 24 minutes",
 * "1–2 business days", "Minutes - 24 hours", "Same day") into approximate
 * minimum arrival minutes so providers can be sorted fairly by speed.
 */
function parseDeliveryText(text: string): number {
  if (/\b(instant|immediate(?:ly)?|real[- ]?time|seconds?)\b/.test(text)) return 1;
  if (/\b(?:under|within)\s*(?:an?|1)\s*min(?:ute)?\b/.test(text)) return 1;
  if (/\bminutes?\s*(?:[-–—]|\bto\b)\s*\d+/.test(text)) return 10;

  // Explicit numeric minutes (take the lower bound of ranges like "15–30 minutes")
  const minMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:(?:[-–—]|\bto\b)\s*\d+(?:\.\d+)?)?\s*(?:min|mins|minute|minutes)\b/);
  if (minMatch) return Math.max(1, Number(minMatch[1]));

  if (/\bminutes?\b/.test(text)) return 10;

  // Explicit numeric hours ("1–2 hours", "within 4 hours", "12–48 working hours", "24–48h")
  const hourMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:(?:[-–—]|\bto\b)\s*\d+(?:\.\d+)?)?\s*(?:business\s+|working\s+|banking\s+)?(?:h|hr|hrs|hour|hours)\b/);
  if (hourMatch) return Math.max(1, Number(hourMatch[1]) * 60);
  if (/\bunder\s*(?:an|1)\s*hour\b/.test(text)) return 45;
  if (/\bsame(?:[- ]?(?:business|working|banking))?[- ]?day\b|\bsame\s+(?:or|to)\s+next\b/.test(text)) return 360;
  if (/\bhours?\b/.test(text)) return 180;

  // Explicit numeric days ("1 business day", "1–2 days", "2-5 working days", "3+ days")
  const dayMatch = text.match(/(\d+(?:\.\d+)?)\s*\+?(?:\s*(?:[-–—]|\bto\b)\s*\d+(?:\.\d+)?\+?)?\s*(?:business\s+|working\s+|banking\s+)?days?\b/);
  if (dayMatch) return Math.max(60, Number(dayMatch[1]) * 1440);
  const offsetMatch = text.match(/\b[dt]\+(\d+)\b/);
  if (offsetMatch) {
    const days = Number(offsetMatch[1]);
    return days === 0 ? 360 : Math.max(60, days * 1440);
  }
  if (/\bnext[- ]?(?:(?:business|working|banking)[- ]?)?day\b/.test(text)) return 1440;

  return Number.POSITIVE_INFINITY;
}

export function deliveryMinutes(label: string | null | undefined): number {
  if (!label) return Number.POSITIVE_INFINITY;
  const text = label.trim().toLowerCase();
  if (!text || /varies|depends|unknown|check provider|not published/.test(text)) return Number.POSITIVE_INFINITY;
  const primary = text.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const parsed = primary ? parseDeliveryText(primary) : Number.POSITIVE_INFINITY;
  return Number.isFinite(parsed) ? parsed : parseDeliveryText(text);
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
  return Boolean(row && row.recipientAmount != null && (row.feeAmount == null || !Number.isFinite(row.feeAmount)));
}

export function sortPriceEntries<T extends SortablePriceEntry>(
  entries: T[],
  options: {
    sort: PriceSortMode;
    amount: number;
    from?: string;
    referenceRate?: number | null;
    deliveryFor?: (entry: T) => string | null;
    activePromotions?: ReadonlySet<string>;
  },
): T[] {
  const { sort, deliveryFor, activePromotions } = options;
  const list = [...entries];
  const upperFrom = options.from?.trim().toUpperCase();

  const hasPayout = (e: T) => (e.quote?.recipientAmount != null ? 0 : 1);
  const isPartialReference = (e: T) => (isPartialPublishedReference(e.quote) ? 1 : 0);
  const isFxOnly = (e: T) => (isFxOnlyReference(e.quote) ? 1 : 0);
  const missingFee = (e: T) => (hasMissingFee(e.quote) ? 1 : 0);
  const hasFee = (e: T) => (e.quote?.feeAmount != null && Number.isFinite(e.quote.feeAmount) ? 0 : 1);
  const foreignFee = (e: T) => {
    if (!upperFrom || e.quote?.feeAmount == null || !Number.isFinite(e.quote.feeAmount)) return 0;
    const fc = e.quote.feeCurrency?.trim().toUpperCase();
    return fc && fc !== upperFrom ? 1 : 0;
  };
  const payout = (e: T) => e.quote?.recipientAmount ?? Number.NEGATIVE_INFINITY;
  const fee = (e: T) => (e.quote?.feeAmount != null && Number.isFinite(e.quote.feeAmount) ? e.quote.feeAmount : Number.POSITIVE_INFINITY);
  const speed = (e: T) => deliveryMinutes(deliveryFor ? deliveryFor(e) : e.quote?.delivery);
  const promoted = (e: T) => Number(e.quote?.recipientAmount != null && Boolean(activePromotions?.has(providerIdentity(e.providerSlug))));

  if (sort === "cheapest") {
    list.sort((a, b) =>
      hasPayout(a) - hasPayout(b)
      || isPartialReference(a) - isPartialReference(b)
      || isFxOnly(a) - isFxOnly(b)
      || missingFee(a) - missingFee(b)
      || payout(b) - payout(a)
      || fee(a) - fee(b)
      || speed(a) - speed(b)
      || a.providerName.localeCompare(b.providerName));
  } else if (sort === "fastest") {
    list.sort((a, b) =>
      hasPayout(a) - hasPayout(b)
      || isPartialReference(a) - isPartialReference(b)
      || isFxOnly(a) - isFxOnly(b)
      || speed(a) - speed(b)
      || payout(b) - payout(a)
      || fee(a) - fee(b)
      || a.providerName.localeCompare(b.providerName));
  } else if (sort === "lowest_fee") {
    list.sort((a, b) =>
      hasPayout(a) - hasPayout(b)
      || isPartialReference(a) - isPartialReference(b)
      || isFxOnly(a) - isFxOnly(b)
      || hasFee(a) - hasFee(b)
      || foreignFee(a) - foreignFee(b)
      || fee(a) - fee(b)
      || payout(b) - payout(a)
      || speed(a) - speed(b)
      || a.providerName.localeCompare(b.providerName));
  } else if (sort === "name") {
    list.sort((a, b) => a.providerName.localeCompare(b.providerName));
  } else if (sort === "recommended") {
    list.sort((a, b) =>
      hasPayout(a) - hasPayout(b)
      || isPartialReference(a) - isPartialReference(b)
      || isFxOnly(a) - isFxOnly(b)
      || promoted(b) - promoted(a));
  }
  // Providers that need cash paid by hand are never first, whatever they would earn on price alone.
  return sort === "name" ? list : demoteCashFirst(list, (e) => e.quote?.recipientAmount != null);
}
