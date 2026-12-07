import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { resolvePriceInput, runPriceCheck } from "../../../../lib/pricing";
import { recordPriceCheck } from "../../../../lib/quote-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Prices Railor's busiest global corridors once a day at a standard amount for
 * BOTH personal and business profiles, so history charts have daily points even
 * when nobody checked them manually. Prices come strictly from the same live
 * public sources a visitor's check uses.
 */
const CORRIDORS: Array<[string, string]> = [
  // India & South Asia
  ["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"], ["CAD", "INR"], ["AUD", "INR"], ["SGD", "INR"],
  ["INR", "USD"], ["INR", "GBP"], ["USD", "PKR"],
  // Japan, Middle East & Asia-Pacific
  ["JPY", "GBP"], ["JPY", "AED"], ["JPY", "USD"], ["EUR", "JPY"], ["USD", "JPY"],
  ["GBP", "AUD"], ["AUD", "GBP"], ["AUD", "USD"], ["SGD", "MYR"], ["MYR", "AED"],
  ["USD", "PHP"], ["AED", "PHP"], ["USD", "SGD"], ["USD", "AED"],
  // Europe, UK, North America, LatAm & Africa
  ["USD", "EUR"], ["GBP", "EUR"], ["EUR", "GBP"], ["GBP", "USD"], ["USD", "GBP"],
  ["USD", "CAD"], ["CAD", "EUR"], ["USD", "AUD"], ["CHF", "USD"], ["EUR", "PLN"],
  ["USD", "MXN"], ["USD", "BRL"], ["USD", "NGN"], ["GBP", "NGN"],
];
const PROFILES = ["personal", "business"] as const;
const amountFor = (from: string) => (from === "INR" ? 50_000 : 1_000);
const CONCURRENCY = 4;

/**
 * The "size" run (`?tier=size`, its own daily job) prices business sends at
 * about $10,000 and $100,000, since business prices change with size. Amounts
 * are round figures in the sending currency, close to those dollar values.
 */
const SIZE_AMOUNTS: Record<string, [number, number]> = {
  USD: [10_000, 100_000], EUR: [10_000, 100_000], GBP: [10_000, 100_000], CHF: [10_000, 100_000],
  CAD: [15_000, 150_000], AUD: [15_000, 150_000], SGD: [15_000, 150_000],
  AED: [40_000, 400_000], MYR: [45_000, 450_000], INR: [800_000, 8_000_000], JPY: [1_500_000, 15_000_000],
};

function tasksFor(tier: string | null) {
  if (tier === "size") {
    return CORRIDORS.flatMap(([from, to]) => (SIZE_AMOUNTS[from] ?? []).map((amount) => ({ from, to, profile: "business" as const, amount })));
  }
  return CORRIDORS.flatMap(([from, to]) => PROFILES.map((profile) => ({ from, to, profile, amount: amountFor(from) })));
}

export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  const started = Date.now();
  let checked = 0;
  let recorded = 0;
  const failed: string[] = [];
  const tier = new URL(request.url).searchParams.get("tier");
  const tasks = tasksFor(tier);

  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    if (Date.now() - started > 240_000) break;
    const batch = tasks.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(async ({ from, to, profile, amount }) => {
      try {
        const input = await resolvePriceInput({ from, to, amount: String(amount) }, null, profile);
        const result = await runPriceCheck(null, {
          sourceCurrency: input.from, destinationCurrency: input.to, destinationCountry: input.destinationCountry, amount: input.amount, includeMarket: input.market, context: input.context,
        });
        // Recorded here directly too, since `after()` work may not finish inside a cron invocation.
        recorded += await recordPriceCheck({ ...result.input, profile }, result.rows, result.reference?.rate ?? null);
        checked += 1;
      } catch {
        failed.push(`${from}-${to}:${profile}:${amount}`);
      }
    }));
  }
  console.log(JSON.stringify({ event: "quote_snapshots_recorded", tier: tier ?? "standard", checked, recorded, failed }));
  return NextResponse.json({ ok: true, checked, recorded, failed });
}

export { POST as GET };
