import "server-only";
import { unstable_cache } from "next/cache";
import { and, countDistinct, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, quoteSnapshots as quotes } from "@railor/database";
import { comparisonRoutes } from "./comparison-routes";
import { CURRENCY_HOME_COUNTRY, defaultAmountForCurrency } from "./price-destination";

// The daily collector uses a different ticket size for INR, JPY, AED, etc.
// Match that exact ticket, without making arbitrary visitor amounts public.
const standardAmounts = Object.fromEntries(Object.keys(CURRENCY_HOME_COUNTRY)
  .map(code => [code, defaultAmountForCurrency(code)]));

// Only return currency codes and profile. No amounts, provider records or workspace quotes.
const recent = unstable_cache(async () => {
  const db = await getDb();
  const now = Date.now();
  const since = new Date(now - 6 * 86400000).toISOString().slice(0, 10);
  return db.selectDistinct({
    from: quotes.sourceCurrency, to: quotes.destinationCurrency, profile: quotes.profile,
  }).from(quotes).where(and(
    gte(quotes.observedOn, since), lte(quotes.observedOn, new Date(now).toISOString().slice(0, 10)),
    sql`${quotes.amount} = (${JSON.stringify(standardAmounts)}::jsonb ->> ${quotes.sourceCurrency})::numeric`,
    gt(quotes.recipientAmount, "0"),
    inArray(quotes.profile, ["business", "personal"]), inArray(quotes.basis, ["published", "live_public"]),
  )).groupBy(quotes.sourceCurrency, quotes.destinationCurrency, quotes.profile, quotes.observedOn)
    .having(gt(countDistinct(sql`regexp_replace(lower(${quotes.providerSlug}), '^market:', '')`), 1));
}, ["compare-route-coverage-v2"], { revalidate: 300 });

export async function comparisonCoverage() {
  return comparisonRoutes(await recent().catch(() => []));
}
