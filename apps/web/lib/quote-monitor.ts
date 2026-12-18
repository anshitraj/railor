import "server-only";
import type { PriceRow } from "@railor/core";
import { getDb, snapshotHistory, type SnapshotDay } from "@railor/database";
import { providerIdentity } from "./price-display";
import { countCompleteProviders, knownFee, staleQuote, validPayout } from "./quote-quality";

const DAY_MS = 86_400_000;
const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export type SnapshotTask = { from: string; to: string; amount: number; profile: string };
export const taskKey = (task: SnapshotTask) => `${task.from}-${task.to}:${task.profile}:${task.amount}`;

export type QuoteIssue = {
  route: string;
  problem: "collection_failed" | "collection_skipped" | "storage_failed" | "history_unavailable"
    | "missing_price" | "expired_or_stale" | "missing_fee" | "payout_jump" | "low_coverage";
  provider?: string;
  complete?: number;
  changePct?: number;
};

export async function priorSnapshots(task: SnapshotTask, now: number) {
  return snapshotHistory(await getDb(), { ...task, since: utcDay(now - 7 * DAY_MS) });
}

/** Compare like-for-like payouts after removing the movement in the reference FX rate. */
function payoutChange(row: PriceRow, prior: SnapshotDay["quotes"], rate: number | null): number | null {
  if (!validPayout(row.recipientAmount) || row.publicOffer || row.partial || !knownFee(row)) return null;
  const ratios = prior.filter(q => q.basis === row.basis && q.fee !== null && validPayout(q.recipientAmount))
    .map(q => q.recipientAmount * (validPayout(rate) && validPayout(q.midMarketRate) ? rate / q.midMarketRate : 1))
    .sort((a, b) => a - b);
  if (!ratios.length) return null;
  const middle = Math.floor(ratios.length / 2);
  const baseline = ratios.length % 2 ? ratios[middle]! : (ratios[middle - 1]! + ratios[middle]!) / 2;
  return (row.recipientAmount / baseline - 1) * 100;
}

/** History also contains today's user checks and writes. Never let those mask a regression. */
export function inspectSnapshot(task: SnapshotTask, rows: PriceRow[], rate: number | null, history: SnapshotDay[], now: number): QuoteIssue[] {
  const route = taskKey(task);
  const issues: QuoteIssue[] = [];
  const previous = new Map<string, SnapshotDay["quotes"]>();
  const today = utcDay(now);
  const since = utcDay(now - 7 * DAY_MS);
  for (const day of history) {
    if (day.date >= today || day.date < since) continue;
    for (const quote of day.quotes) {
      if (quote.basis === "market_estimate") continue;
      const provider = providerIdentity(quote.providerSlug);
      const prior = previous.get(provider) ?? [];
      prior.push(quote);
      previous.set(provider, prior);
    }
  }
  const seen = new Set<string>();
  const reported = new Set<string>();
  function flag(provider: string, problem: QuoteIssue["problem"], changePct?: number) {
    const key = `${provider}:${problem}`;
    if (reported.has(key)) return;
    reported.add(key);
    issues.push({ route, provider, problem, changePct });
  }
  for (const row of rows) {
    if (row.basis === "market_estimate" || row.profileAssessment?.status === "not_supported") continue;
    const provider = providerIdentity(row.providerSlug);
    seen.add(provider);
    if (staleQuote(row, now)) {
      flag(provider, "expired_or_stale");
      continue;
    }
    if (!validPayout(row.recipientAmount)) {
      flag(provider, "missing_price");
      continue;
    }
    if (!knownFee(row)) flag(provider, "missing_fee");
    const change = payoutChange(row, previous.get(provider) ?? [], rate);
    if (change !== null && Math.abs(change) >= 10) flag(provider, "payout_jump", Math.round(change * 10) / 10);
  }
  // A single ad-hoc observation in the past week isn't enough to expect daily coverage.
  for (const [provider, prior] of previous) {
    if (!seen.has(provider) && prior.length >= 2) flag(provider, "missing_price");
  }
  if (!seen.size && !issues.length) issues.push({ route, problem: "missing_price" });
  const complete = countCompleteProviders(rows, now);
  if (complete < 2) issues.push({ route, problem: "low_coverage", complete });
  return issues;
}
