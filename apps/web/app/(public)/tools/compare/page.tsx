import { ProviderWorkspace } from "../../../../components/app/provider-workspace";
import { GatewayMatchupBoard } from "../../../../components/price/gateway-matchup-board";
import { comparisonCoverage } from "../../../../lib/comparison-coverage";
import { publicComparisonRoute } from "../../../../lib/comparison-routes";
import { initialGatewayPair } from "../../../../lib/gateway-matchup";
import { savedProviderSlug } from "../../../../lib/saved-transfer";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Compare transfer providers and payment gateways",
  description: "Compare two providers side by side, check payout differences and share the result.",
  path: "/tools/compare",
});

export default async function PublicCompare({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  if (params.type === "gateways") {
    const pair = initialGatewayPair(params);
    return <GatewayMatchupBoard key={pair.join(",")} initial={pair} base="/tools/compare" />;
  }
  const slugs = typeof params.providers === "string" ? params.providers.split(",", 2).map(savedProviderSlug) : [];
  const routes = await comparisonCoverage();
  const startingPair = publicComparisonRoute(routes, params);
  // Only the currency pairs are public. The advanced route board needs the workspace catalog.
  return <ProviderWorkspace guest key={[startingPair.from, startingPair.to, ...slugs].join(",")}
    routes={routes} startingPair={startingPair} providers={[]} countries={[]}
    initialProviders={[slugs[0] ?? "", slugs[1] ?? ""]} initialCountry="" />;
}
