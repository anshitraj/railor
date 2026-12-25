import { loadProviderSummaries, loadReferenceData } from "@railor/core";
import { ProviderWorkspace } from "../../../components/app/provider-workspace";
import { requireSignedIn } from "../../../lib/sign-in-gate";
import { GatewayMatchupBoard } from "../../../components/price/gateway-matchup-board";
import { initialGatewayPair } from "../../../lib/gateway-matchup";
import { comparisonCoverage } from "../../../lib/comparison-coverage";
import { comparisonProviderSlug } from "../../../lib/comparison-provider";
import { linkedComparison } from "../../../lib/comparison-routes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare providers" };

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const session = await requireSignedIn(params.type === "gateways" ? "/app/compare?type=gateways" : "/app/compare");
  if (params.type === "gateways") {
    return <GatewayMatchupBoard initial={initialGatewayPair(params)} />;
  }
  const [summaries, reference, routes] = await Promise.all([loadProviderSummaries(), loadReferenceData(), comparisonCoverage()]);
  const providers = summaries.filter(provider => !provider.isDemo)
    .map(({ slug, name, category, description, products, countryCount, currencyCount }) => ({
      value: slug,
      label: name,
      category,
      description: description ?? null,
      products,
      countryCount,
      currencyCount,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const countries = reference.countries.map(country => ({ value: country.code, label: country.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const requested = typeof params.providers === "string" ? params.providers.split(",", 2).map(comparisonProviderSlug) : [];
  const homeCountry = session?.organization?.entityCountry ?? "";
  const paramFrom = typeof params.from === "string" ? params.from.toUpperCase() : "";
  const paramTo = typeof params.to === "string" ? params.to.toUpperCase() : "";
  const hasParamRoute = countries.some(c => c.value === paramFrom) && countries.some(c => c.value === paramTo);
  // A live calculator may have a price before its directory profile exists.
  const selected = [...new Set(requested)].filter((slug): slug is string =>
    !!slug && (!hasParamRoute || providers.some(provider => provider.value === slug)));
  const initial = linkedComparison(routes, params);

  return (
    <div className="flex flex-col gap-5">
      <ProviderWorkspace
        key={[initial.from, initial.to, initial.profile, initial.direction, initial.method, initial.amount, ...selected].join(",")}
        initialInput={initial}
        routes={routes}
        providers={providers}
        countries={countries}
        initialProviders={[selected[0] ?? "", selected[1] ?? ""]}
        initialCountry={countries.some(country => country.value === homeCountry) ? homeCountry : ""}
        initialRoute={hasParamRoute ? { from: paramFrom, to: paramTo } : undefined}
      />
    </div>
  );
}
