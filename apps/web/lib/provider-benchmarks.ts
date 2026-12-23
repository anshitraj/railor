import type { ProviderHistory } from "./provider-history";
import { median, type Source } from "./market-benchmark";

type Reading = { date: string; payout: number; reference: number; gap: number; source: string };
type Series = { slug: string; name: string; readings: Reading[] };

function sourceLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

/** A provider's own daily observations against the same day's reference.
 * No substituted amounts, market-feed duplicates, mixed bases or estimated missing days.
 * Daily history has no matching payment method or promotion key, so we don't declare a winner. */
export function providerBenchmarks(history: ProviderHistory, basis: Source) {
  const providers = new Map<string, Series>();
  const dates = new Set<string>();
  const exact = history.amount === history.requested;
  if (exact) for (const day of history.days) {
    const reference = day.midMarket;
    if (!reference || !Number.isFinite(reference) || reference <= 0) continue;
    const seen = new Set<string>();
    for (const quote of day.quotes) {
      const slug = quote.providerSlug.toLowerCase();
      if (!slug || slug.startsWith("market:") || seen.has(slug) || quote.basis !== basis) continue;
      const payout = quote.recipientAmount;
      const source = sourceLink(quote.sourceUrl);
      if (!source || !Number.isFinite(payout) || payout <= 0 ||
          quote.fee === null || !Number.isFinite(quote.fee) || quote.fee < 0) continue;
      const gap = (1 - payout / reference) * 100;
      if (!Number.isFinite(gap)) continue;
      const series: Series = providers.get(slug) ?? { slug, name: quote.providerName, readings: [] };
      series.readings.push({ date: day.date, payout, reference, gap, source });
      providers.set(slug, series);
      dates.add(day.date);
      seen.add(slug);
    }
  }
  const rows = Array.from(providers.values(), series => ({
    ...series,
    latest: series.readings[series.readings.length - 1]!,
    medianGap: series.readings.length >= 2 ? median(series.readings.map(r => r.gap)) : null,
  })).sort((a, b) => b.readings.length - a.readings.length || a.name.localeCompare(b.name));
  return { exact, rows, daysObserved: dates.size };
}
