import "server-only";
import { unstable_cache } from "next/cache";
import { and, countDistinct, eq, gt, gte, inArray, sql } from "drizzle-orm";
import { getDb, quoteSnapshots as quotes } from "@railor/database";
import { comparisonRoutes } from "./comparison-routes";

// Only return currency codes and profile. No amounts, provider records or workspace quotes.
const recent = unstable_cache(async () => {
  const db = await getDb();
  const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  return db.selectDistinct({
    from: quotes.sourceCurrency, to: quotes.destinationCurrency, profile: quotes.profile,
  }).from(quotes).where(and(
    gte(quotes.observedOn, since), eq(quotes.amount, "1000.00"), gt(quotes.recipientAmount, "0"),
    inArray(quotes.profile, ["business", "personal"]), inArray(quotes.basis, ["published", "live_public"]),
  )).groupBy(quotes.sourceCurrency, quotes.destinationCurrency, quotes.profile, quotes.observedOn)
    .having(gt(countDistinct(sql`regexp_replace(lower(${quotes.providerSlug}), '^market:', '')`), 1));
}, ["compare-route-coverage-v1"], { revalidate: 300 });

export async function comparisonCoverage() {
  return comparisonRoutes(await recent().catch(() => []));
}
