import { NextResponse } from "next/server";
import { ensureMigrated, getDb, recordQuoteSnapshots } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { defaultAmountForCurrency } from "../../../../lib/price-destination";
import { resolvePriceInput, runPriceCheck } from "../../../../lib/pricing";
import { snapshotRows } from "../../../../lib/quote-history";
import { inspectSnapshot, priorSnapshots, taskKey, type QuoteIssue } from "../../../../lib/quote-monitor";
import { alertOperators } from "../../../../lib/quote-monitor-alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Prices Railor's busiest global corridors once a day at a standard amount for
 * BOTH personal and business profiles, so history charts have daily points even
 * when nobody checked them manually. Prices come strictly from the same live
 * public sources a visitor's check uses.
 */
const SNAPSHOT_CORRIDORS: Array<[string, string]> = [
  // India & South Asia
  ["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"], ["CAD", "INR"], ["AUD", "INR"], ["SGD", "INR"],
  ["INR", "USD"], ["INR", "GBP"], ["USD", "PKR"], ["AED", "PKR"], ["GBP", "PKR"], ["SAR", "PKR"],
  // Japan, Middle East & Asia-Pacific
  ["JPY", "GBP"], ["JPY", "AED"], ["JPY", "USD"], ["EUR", "JPY"], ["USD", "JPY"],
  ["GBP", "AUD"], ["AUD", "GBP"], ["AUD", "USD"], ["SGD", "MYR"], ["MYR", "AED"],
  ["USD", "PHP"], ["AED", "PHP"], ["GBP", "PHP"], ["CAD", "PHP"], ["AUD", "PHP"], ["SGD", "PHP"], ["SAR", "PHP"],
  ["SGD", "IDR"], ["USD", "VND"], ["USD", "SGD"], ["USD", "AED"],
  // Europe, UK, North America, LatAm & Africa
  ["USD", "EUR"], ["GBP", "EUR"], ["EUR", "GBP"], ["GBP", "USD"], ["USD", "GBP"],
  ["USD", "CAD"], ["CAD", "EUR"], ["USD", "AUD"], ["CHF", "USD"], ["EUR", "PLN"], ["EUR", "MAD"],
  ["USD", "MXN"], ["USD", "BRL"], ["USD", "COP"], ["USD", "NGN"], ["GBP", "NGN"], ["USD", "KES"],
];
const PROFILES = ["personal", "business"] as const;
const CONCURRENCY = 4;

/**
 * The "size" run (`?tier=size`, its own daily job) prices business sends at
 * about $10,000 and $100,000, since business prices change with size. Amounts
 * are round figures in the sending currency, close to those dollar values.
 */
const SIZE_AMOUNTS: Record<string, [number, number]> = {
  USD: [10_000, 100_000], EUR: [10_000, 100_000], GBP: [10_000, 100_000], CHF: [10_000, 100_000],
  CAD: [15_000, 150_000], AUD: [15_000, 150_000], SGD: [15_000, 150_000],
  AED: [40_000, 400_000], SAR: [40_000, 400_000], MYR: [45_000, 450_000], INR: [800_000, 8_000_000], JPY: [1_500_000, 15_000_000],
};

function tasksFor(tier: string | null) {
  if (tier === "size") {
    return SNAPSHOT_CORRIDORS.flatMap(([from, to]) => (SIZE_AMOUNTS[from] ?? []).map((amount) => ({ from, to, profile: "business" as const, amount })));
  }
  return SNAPSHOT_CORRIDORS.flatMap(([from, to]) => PROFILES.map((profile) => ({ from, to, profile, amount: defaultAmountForCurrency(from) })));
}

export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  const started = Date.now();
  const tier = new URL(request.url).searchParams.get("tier") === "size" ? "size" : "standard";
  const tasks = tasksFor(tier);
  const issues: QuoteIssue[] = [];
  let checked = 0;
  let recorded = 0;
  const failed: string[] = [];
  const skipped: string[] = [];
  try {
    await ensureMigrated();
  } catch {
    console.error(JSON.stringify({ event: "quote_snapshot_initialization_failed", tier, total: tasks.length }));
    return NextResponse.json({ ok: false, tier, checked, recorded, failed, skipped: tasks.map(taskKey) }, { status: 503 });
  }

  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    if (Date.now() - started > 240_000) {
      skipped.push(...tasks.slice(i).map(taskKey));
      break;
    }
    const batch = tasks.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async task => {
      const { from, to, profile, amount } = task;
      const route = taskKey(task);
      let stage: QuoteIssue["problem"] = "collection_failed";
      try {
        const input = await resolvePriceInput({ from, to, amount: String(amount) }, null, profile);
        const result = await runPriceCheck(null, {
          sourceCurrency: input.from, destinationCurrency: input.to, destinationCountry: input.destinationCountry, amount: input.amount, includeMarket: input.market, context: input.context,
        });
        const now = Date.now();
        const history = await priorSnapshots(task, now).catch(() => {
          issues.push({ route, problem: "history_unavailable" });
          return [];
        });
        const rate = result.reference?.rate ?? null;
        issues.push(...inspectSnapshot(task, result.rows, rate, history, now));
        // The interactive writer suppresses failures. The scheduler must know when persistence fails.
        stage = "storage_failed";
        recorded += await recordQuoteSnapshots(await getDb(), snapshotRows({ ...result.input, profile }, result.rows, rate));
        checked += 1;
      } catch {
        failed.push(route);
        issues.push({ route, problem: stage });
      }
    }));
  }
  for (const route of skipped) issues.push({ route, problem: "collection_skipped" });
  const affected = new Set(issues.map(issue => issue.route));
  for (const route of affected) {
    console.warn(JSON.stringify({ event: "quote_snapshot_issue", tier, route, issues: issues.filter(issue => issue.route === route) }));
  }
  const alert = await alertOperators(tier, issues);
  // Retry broken jobs, not a provider's persistent data-quality gaps.
  const ok = !failed.length && !skipped.length && !issues.some(issue => issue.problem === "history_unavailable");
  const summary = { ok, tier, total: tasks.length, checked, recorded, failed, skipped, affected: affected.size, alert };
  console.log(JSON.stringify({ event: "quote_snapshots_recorded", ...summary }));
  return NextResponse.json({ ...summary, issues }, { status: ok ? 200 : 503 });
}

export { POST as GET };
