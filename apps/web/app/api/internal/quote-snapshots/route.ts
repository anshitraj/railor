import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { resolvePriceInput, runPriceCheck } from "../../../../lib/pricing";
import { recordPriceCheck } from "../../../../lib/quote-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Prices Railor's busiest corridors once a day at a standard amount, so their
 * history charts have a point every day even when nobody checked them. Each
 * check records the public quotes it found; prices themselves come only from
 * the same sources a visitor's check uses.
 */
const CORRIDORS: Array<[string, string]> = [
  ["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"], ["CAD", "INR"], ["AUD", "INR"], ["SGD", "INR"],
  ["USD", "PKR"], ["USD", "PHP"], ["USD", "MXN"], ["USD", "NGN"], ["GBP", "EUR"], ["USD", "EUR"],
];
const AMOUNT = 1_000;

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

function tasksFor(tier: string | null): Array<{ from: string; to: string; profile: "personal" | "business"; amount: number }> {
  if (tier === "size") {
    return CORRIDORS.flatMap(([from, to]) => (SIZE_AMOUNTS[from] ?? []).map((amount) => ({ from, to, profile: "business" as const, amount })));
  }
  return CORRIDORS.map(([from, to]) => ({ from, to, profile: "personal" as const, amount: AMOUNT }));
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
  for (const { from, to, profile, amount } of tasksFor(tier)) {
    if (Date.now() - started > 240_000) break;
    try {
      // The same input a signed-out visitor's check for this pair resolves to.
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
  }
  console.log(JSON.stringify({ event: "quote_snapshots_recorded", tier: tier ?? "standard", checked, recorded, failed }));
  return NextResponse.json({ ok: true, checked, recorded, failed });
}

export { POST as GET };
