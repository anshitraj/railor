import "server-only";
import { ApiError, type PublicApiContext } from "./api-auth";
import { cached } from "./cache";
import { marketBenchmarks } from "./market-benchmark";
import { summarize, type BasisFilter, type Route, type Segment, type WindowDays } from "./fx-insights";
import { loadProviderHistory } from "./provider-history";

export const historyMethodology = "Daily UTC snapshots. Gaps are relative to mid-market. Benchmarks separate public quotes and published fees at the exact amount. Cost changes compare the same providers on consecutive days against each day’s reference, in basis points. Positive means more expensive. Promotions, timing, payment methods and eligibility may differ. No settlement data.";

export function requirePricingIntelligence(context: Pick<PublicApiContext, "tier">) {
  if (context.tier !== "business" && context.tier !== "enterprise") {
    throw new ApiError(403, "business_required", "Pricing intelligence requires a Business or Enterprise API key.");
  }
}

type HistoryQuery = Route & { profile: Segment; days: WindowDays; basis: BasisFilter };

/** Shared by the REST endpoint and MCP. The chart's closest amount is never a price for this request. */
export async function readPricingIntelligence({ from, to, amount, profile, days, basis }: HistoryQuery) {
  const today = new Date().toISOString().slice(0, 10);
  const history = await cached(`provider-history:${today}:${from}:${to}:${amount}:${profile}:${days}`, 120_000,
    () => loadProviderHistory({ from, to, amount, profile, days }));
  if (history.amount !== amount) {
    throw new ApiError(404, "no_exact_amount", "No observations for this amount. Some recorded amounts: " + history.amounts.join(", "));
  }
  return { history, report: summarize(history, basis), benchmarks: marketBenchmarks(history, basis) };
}
