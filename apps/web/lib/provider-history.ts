import "server-only";
import { getDb, snapshotAmounts, snapshotHistory, type SnapshotDay } from "@railor/database";
import { loadRateHistory } from "./rate-history";

export const PROVIDER_HISTORY_RANGES = [7, 30, 90] as const;
export type ProviderHistoryDays = (typeof PROVIDER_HISTORY_RANGES)[number];

export interface ProviderHistoryDay {
  date: string;
  /** What the amount is worth at that day's reference rate; null on days the source published none. */
  midMarket: number | null;
  midMarketRate: number | null;
  quotes: SnapshotDay["quotes"];
}

export interface ProviderHistory {
  from: string;
  to: string;
  /** The amount the history is for: the requested one when Railor has it, else the closest it recorded. */
  amount: number;
  requested: number;
  profile: string;
  /** Other amounts with recorded history for this pair. */
  amounts: number[];
  days: ProviderHistoryDay[];
  recordedDays: number;
  reference: { source: string; sourceUrl: string };
}

const DAY = 86_400_000;
const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/**
 * Filters out corrupt historical snapshots (e.g. legacy 100x minor-unit quotes saved
 * before the Revolut scaling fix) so a single poisoned database row never blows up
 * the chart's Y-axis or poses as the day's cheapest option.
 */
export function isSaneHistoricalQuote(
  quote: SnapshotDay["quotes"][number],
  amount: number,
  sourceCurrency: string,
  midMarketRate: number | null,
): boolean {
  if (!Number.isFinite(quote.recipientAmount) || quote.recipientAmount <= 0) return false;
  if (!midMarketRate || !Number.isFinite(midMarketRate) || midMarketRate <= 0 || !(amount > 0)) return true;
  const expected = amount * midMarketRate;
  const ratio = quote.recipientAmount / expected;
  const rateRatio = quote.rate !== null && quote.rate > 0 ? quote.rate / midMarketRate : null;
  const feeExplained = quote.fee !== null && quote.fee > 0 && (!quote.feeCurrency || quote.feeCurrency === sourceCurrency)
    && quote.fee < amount
    && (() => {
      const afterFeeExpected = (amount - quote.fee) * midMarketRate;
      const netRatio = afterFeeExpected > 0 ? quote.recipientAmount / afterFeeExpected : 0;
      return netRatio >= 0.60 && netRatio <= 1.15;
    })();
  if (ratio > 1.15 || (ratio < 0.35 && !feeExplained)) return false;
  if (rateRatio !== null && (rateRatio > 1.18 || rateRatio < 0.70)) return false;
  return true;
}

/**
 * What arrived through each provider on each day Railor priced this pair,
 * beside the mid-market value of the same amount. Days without a recorded
 * quote come back with no quotes; nothing is filled in.
 */
export async function loadProviderHistory(input: { from: string; to: string; amount: number; profile: string; days: ProviderHistoryDays }, now = new Date()): Promise<ProviderHistory> {
  const db = await getDb();
  const start = Date.parse(dateOf(now.getTime())) - (input.days - 1) * DAY;
  const since = dateOf(start);
  const available = await snapshotAmounts(db, { from: input.from, to: input.to, profile: input.profile, since });
  const exact = available.find((row) => Math.abs(row.amount - input.amount) < 0.005);
  // Prefer the exact amount; otherwise the closest recorded amount, favouring ones with more days.
  const chosen = exact ?? [...available].sort((a, b) => Math.abs(Math.log(a.amount / input.amount)) - Math.abs(Math.log(b.amount / input.amount)) || b.days - a.days)[0];
  const amount = chosen?.amount ?? input.amount;
  const [recorded, reference] = await Promise.all([
    chosen ? snapshotHistory(db, { from: input.from, to: input.to, amount, profile: input.profile, since }) : Promise.resolve([]),
    loadRateHistory({ mode: "bank", from: input.from, to: input.to, days: input.days === 7 ? 7 : input.days === 30 ? 30 : 90 }, fetch, now).catch(() => null),
  ]);
  const byDate = new Map(recorded.map((day) => [day.date, day.quotes]));
  const rateOn = new Map((reference?.points ?? []).map((point) => [point.date, point.rate]));
  // Median published rate over the window, used ONLY to reject extreme legacy outliers (e.g. 100x bugs)
  // on weekend days that lack both a published reference rate and a stored midMarketRate.
  const knownRates = [...rateOn.values()].filter((v): v is number => v !== null && Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const windowMedianRate = knownRates.length ? knownRates[Math.floor(knownRates.length / 2)]! : null;
  const days = Array.from({ length: input.days }, (_, index) => {
    const date = dateOf(start + index * DAY);
    const rawQuotes = byDate.get(date) ?? [];
    // The day's reference rate; where the published series has a gap, the rate Railor recorded with that day's quotes.
    const rate = rateOn.get(date) ?? rawQuotes.find((quote) => quote.midMarketRate !== null && quote.midMarketRate > 0)?.midMarketRate ?? null;
    const sanityRate = rate ?? windowMedianRate;
    const quotes = rawQuotes
      .filter((quote) => isSaneHistoricalQuote(quote, amount, input.from, sanityRate))
      .sort((a, b) => b.recipientAmount - a.recipientAmount);
    return { date, midMarketRate: rate, midMarket: rate === null ? null : Math.round(amount * rate * 100) / 100, quotes };
  });
  const recordedDays = days.filter((day) => day.quotes.length > 0).length;
  return {
    from: input.from,
    to: input.to,
    amount,
    requested: input.amount,
    profile: input.profile,
    amounts: available.map((row) => row.amount).sort((a, b) => a - b).slice(0, 8),
    days,
    recordedDays,
    reference: { source: reference?.source ?? "Railor price checks", sourceUrl: reference?.sourceUrl ?? "https://frankfurter.dev/" },
  };
}
