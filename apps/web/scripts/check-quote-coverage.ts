/**
 * Manual anonymous diagnostics. Use public sources only. Never emit a rate,
 * payout, quote payload, private URL, credential, or underlying provider error.
 * Run with pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-quote-coverage.ts --personal
 */
import { comparePrices } from "@railor/core";
import { officialHistory } from "@railor/core/official-rates";
import { schedule } from "../lib/collection-plan";
import { comparisonFeeSchedules, comparisonOptions } from "../lib/comparison-options";
import { comparisonGap, completePrice, quoteContext, type QuoteInput } from "../lib/provider-quote";
import { CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "../lib/price-destination";
import { currentReference } from "../lib/price-view";

const pairs = [...new Map(schedule.map(({ ticket: { from, to } }) => [from + to, { from, to }])).values()];
const mode = process.argv[2];
async function checkRates(days: number) {
  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.parse(end) - (days - 1) * 86400000).toISOString().slice(0, 10);
  const missing: string[] = [];
  const sizes: number[] = [];
  for (const { from, to } of pairs) {
    const history = await officialHistory(from, to, start, end, fetch, days === 6).catch(() => null);
    if (history?.rates.size) sizes.push(history.rates.size);
    else missing.push(from + "-" + to);
  }
  console.log(JSON.stringify({ days, pairs: pairs.length, covered: sizes.length,
    minPublications: sizes.length ? Math.min(...sizes) : 0, missing }));
  if (missing.length) process.exitCode = 1;
}

// Additional business amounts exercise fee tiers and minimums. The PH
// examples use the same source-amount scale as the two regression reports.
const businessSamples = [
  { from: "USD", to: "INR" }, { from: "USD", to: "PHP" }, { from: "USD", to: "SGD" },
  { from: "GBP", to: "EUR" }, { from: "GBP", to: "NGN" }, { from: "EUR", to: "NGN" },
  { from: "PHP", to: "GBP" }, { from: "PHP", to: "ZAR" },
];

async function checkProviders(mode: string, tier?: number) {
  const profile = mode === "--personal" ? "personal" : "business";
  const receive = mode === "--receive";
  const routes = tier ? businessSamples : receive ? pairs.filter(route => route.to === "INR") : [...pairs];
  if (!receive && !tier) routes.push({ from: "PHP", to: "GBP" }, { from: "PHP", to: "ZAR" });
  const totals = { checked: 0, withReference: 0, withProvider: 0, twoProviders: 0, withComplete: 0, twoComplete: 0,
    comparable: 0, feeSchedulesOnly: 0, errors: 0 };
  // Disjoint gaps keep a second indication from hiding a missing price.
  // Report public route codes only, never a price, quote payload or error.
  const gaps = { noComplete: [] as string[], oneComplete: [] as string[], differentTerms: [] as string[], failed: [] as string[] };
  const fewerThanTwo: string[] = [];
  const noReference: string[] = [];
  // One user-sized check at a time. No stored snapshots or connected accounts.
  for (const { from, to } of routes) {
    const amount = tier ?? (from === "PHP" ? 1000 : defaultAmountForCurrency(from));
    const input: QuoteInput = { from, to, amount: String(amount), profile,
      direction: receive ? "receive" : "send", method: receive ? "local_bank" : "any" };
    totals.checked++;
    try {
      const result = await comparePrices({ sourceCurrency: from, destinationCurrency: to, amount,
        context: quoteContext(input), destinationCountry: CURRENCY_HOME_COUNTRY[to], includeMarket: true });
      const now = Date.now();
      const choices = comparisonOptions(result, input, now);
      if (currentReference(result.reference, now)) totals.withReference++;
      else noReference.push(from + "-" + to);
      if (choices.length) totals.withProvider++;
      else if (comparisonFeeSchedules(result, input, now, choices).length) totals.feeSchedulesOnly++;
      if (choices.length >= 2) totals.twoProviders++;
      else fewerThanTwo.push(from + "-" + to);
      const complete = choices.filter(completePrice);
      if (complete.length) totals.withComplete++;
      if (complete.length >= 2) totals.twoComplete++;
      const pair = from + "-" + to;
      if (!complete.length) gaps.noComplete.push(pair);
      else if (complete.length === 1) gaps.oneComplete.push(pair);
      else if (complete.some((a, i) => complete.slice(i + 1).some(b => comparisonGap([a, b], to)))) totals.comparable++;
      else gaps.differentTerms.push(pair);
    } catch {
      totals.errors++;
      gaps.failed.push(from + "-" + to);
      fewerThanTwo.push(from + "-" + to);
    }
  }
  console.log(JSON.stringify({ mode, tier, ...totals, remaining: totals.checked - totals.comparable, gaps, fewerThanTwo, noReference }));
  if (totals.errors || fewerThanTwo.length || noReference.length) process.exitCode = 1;
}

async function main() {
  if (mode === "--all") {
    for (const profile of ["--personal", "--business", "--receive"]) await checkProviders(profile);
    await checkRates(6);
    await checkRates(30);
  } else if (mode === "--tiers") {
    for (const tier of [250, 5_000, 10_000]) await checkProviders("--business", tier);
  } else if (mode === "--benchmarks") {
    await checkRates(6);
    await checkRates(30);
  } else if (mode && ["--personal", "--business", "--receive"].includes(mode)) {
    await checkProviders(mode);
  } else {
    console.error("Choose --all, --personal, --business, --receive, --tiers or --benchmarks.");
    process.exitCode = 2;
  }
}
void main().catch(() => { console.error("Coverage audit could not finish."); process.exitCode = 2; });
