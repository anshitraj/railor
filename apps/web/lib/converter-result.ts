import { gunzipSync, strFromU8 } from "fflate";
import type { MarketCoverageProvider, PriceCheckResult } from "@railor/core";

// The bank converter uses the full candidate list only for unpriced provider
// details and receiving options. Keep it opaque to React Flight and parse it
// once, on demand. The public API, history recording and price rows stay intact.
export type ConverterResult = PriceCheckResult & { candidateDirectory?: string; directoryGzip?: string };

export function converterResult(result: PriceCheckResult): ConverterResult {
  const { marketCoverage, historicalPricing: _history, ...prices } = result;
  const directory = marketCoverage?.allProviders ?? marketCoverage?.providers;
  return directory ? { ...prices, candidateDirectory: JSON.stringify(directory) } : prices;
}

const directories = new WeakMap<ConverterResult, MarketCoverageProvider[]>();
export function converterDirectory(result: ConverterResult | null): MarketCoverageProvider[] {
  if (!result?.candidateDirectory && !result?.directoryGzip) return result?.marketCoverage?.allProviders ?? result?.marketCoverage?.providers ?? [];
  const cached = directories.get(result);
  if (cached) return cached;
  // Only receiving options and unpriced details need the directory. Keep it
  // compressed through hydration, amount edits and ordinary provider selection.
  const json = result.candidateDirectory ?? strFromU8(gunzipSync(
    Uint8Array.from(atob(result.directoryGzip!), char => char.charCodeAt(0)),
  ));
  const directory: MarketCoverageProvider[] = JSON.parse(json);
  directories.set(result, directory);
  return directory;
}
