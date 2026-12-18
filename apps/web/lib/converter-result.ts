import type { MarketCoverageProvider, PriceCheckResult } from "@railor/core";

// The bank converter uses the full candidate list only for unpriced provider
// details and receiving options. Keep it opaque to React Flight and parse it
// once, on demand. The public API, history recording and price rows stay intact.
type ConverterResult = PriceCheckResult & { candidateDirectory?: string };

export function converterResult(result: PriceCheckResult): ConverterResult {
  const { marketCoverage, historicalPricing: _history, ...prices } = result;
  const directory = marketCoverage?.allProviders ?? marketCoverage?.providers;
  return directory ? { ...prices, candidateDirectory: JSON.stringify(directory) } : prices;
}

const directories = new WeakMap<ConverterResult, MarketCoverageProvider[]>();
export function converterDirectory(result: ConverterResult | null): MarketCoverageProvider[] {
  if (!result?.candidateDirectory) return result?.marketCoverage?.allProviders ?? result?.marketCoverage?.providers ?? [];
  const cached = directories.get(result);
  if (cached) return cached;
  const directory: MarketCoverageProvider[] = JSON.parse(result.candidateDirectory);
  directories.set(result, directory);
  return directory;
}
