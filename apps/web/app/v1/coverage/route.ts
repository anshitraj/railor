import { loadProviderInputs, loadReferenceData } from "@railor/core";
import { ApiError } from "../../../lib/api-auth";
import { buildMarketCoverageRows } from "../../../lib/market-coverage";
import { siteOrigin } from "../../../lib/seo";
import { v1Route } from "../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CoverageDepth = "well_served" | "thin" | "none_mapped";

function coverageDepth(payoutProviders: number): CoverageDepth {
  if (payoutProviders >= 3) return "well_served";
  return payoutProviders > 0 ? "thin" : "none_mapped";
}

/**
 * GET /v1/coverage[?region=Europe&country=DE]
 *
 * Public summary of deduplicated, verified payout and onboarding provider depth
 * across all indexed markets. Free, with or without an API key.
 */
export const GET = v1Route("/v1/coverage", "GET", async (_context, request) => {
  const query = new URL(request.url).searchParams;
  const rawRegion = query.get("region")?.trim() || undefined;
  const rawCountry = query.get("country")?.trim().toUpperCase() || undefined;

  if (rawCountry && !/^[A-Z]{2}$/.test(rawCountry)) {
    throw new ApiError(400, "invalid_request", "country must be a 2-letter ISO 3166-1 alpha-2 code.");
  }

  const [reference, providerInputs] = await Promise.all([
    loadReferenceData(),
    loadProviderInputs(),
  ]);

  const allRows = buildMarketCoverageRows({
    countries: reference.countries,
    providerInputs,
  });

  const regions = [...new Set(allRows.map((row) => row.region))].sort((a, b) => a.localeCompare(b));

  let filtered = [...allRows].sort(
    (a, b) => b.payoutProviders - a.payoutProviders || b.onboardingProviders - a.onboardingProviders,
  );
  if (rawRegion) {
    const needle = rawRegion.toLowerCase();
    filtered = filtered.filter((row) => row.region.toLowerCase() === needle);
  }
  if (rawCountry) {
    filtered = filtered.filter((row) => row.code.toUpperCase() === rawCountry);
  }

  let wellServed = 0;
  let thin = 0;
  let noneMapped = 0;
  const markets = filtered.map((row) => {
    const depth = coverageDepth(row.payoutProviders);
    if (depth === "well_served") wellServed += 1;
    else if (depth === "thin") thin += 1;
    else noneMapped += 1;
    return {
      code: row.code,
      name: row.name,
      region: row.region,
      depth,
      payout_providers: row.payoutProviders,
      onboarding_providers: row.onboardingProviders,
      currencies: row.currencies,
    };
  });

  return {
    body: {
      object: "market_coverage",
      total_markets: markets.length,
      well_served: wellServed,
      thin,
      none_mapped: noneMapped,
      regions,
      filters: {
        region: rawRegion ?? null,
        country: rawCountry ?? null,
      },
      markets,
      attribution: { text: "Coverage by Railor", url: `${siteOrigin()}/coverage` },
    },
  };
}, { anonymous: true });
