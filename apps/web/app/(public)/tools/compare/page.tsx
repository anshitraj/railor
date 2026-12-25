import { ProviderWorkspace } from "../../../../components/app/provider-workspace";
import { TransferQuestions } from "../../../../components/marketing/tools/transfer-questions";
import { compareQuestions, gatewayQuestions } from "../../../../lib/transfer-questions";
import { GatewayMatchupBoard } from "../../../../components/price/gateway-matchup-board";
import { comparisonCoverage } from "../../../../lib/comparison-coverage";
import { linkedComparison } from "../../../../lib/comparison-routes";
import { initialGatewayPair } from "../../../../lib/gateway-matchup";
import { comparisonProviderSlug } from "../../../../lib/comparison-provider";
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
    return <>
      <GatewayMatchupBoard key={pair.join(",")} initial={pair} base="/tools/compare" />
      <TransferQuestions title="Accepting international payments" questions={gatewayQuestions} />
    </>;
  }
  const slugs = typeof params.providers === "string" ? params.providers.split(",", 2).map(comparisonProviderSlug) : [];
  const routes = await comparisonCoverage();
  const initial = linkedComparison(routes, params);
  // Only the currency pairs are public. The advanced route board needs the workspace catalog.
  return <><ProviderWorkspace guest key={[initial.from, initial.to, initial.profile, initial.direction, initial.method, initial.amount, ...slugs].join(",")}
    routes={routes} initialInput={initial} providers={[]} countries={[]}
    initialProviders={[slugs[0] ?? "", slugs[1] ?? ""]} initialCountry="" />
    <TransferQuestions title="Comparing transfer providers" questions={compareQuestions} />
  </>;
}
