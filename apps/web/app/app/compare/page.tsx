import { loadProviderSummaries, loadReferenceData } from "@railor/core";
import { ProviderWorkspace } from "../../../components/app/provider-workspace";
import { requireSignedIn } from "../../../lib/sign-in-gate";
import { GatewayMatchupBoard } from "../../../components/price/gateway-matchup-board";
import { gatewayCompany, POPULAR_MATCHUPS } from "../../../lib/gateway-matchup";
import { comparisonCoverage } from "../../../lib/comparison-coverage";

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
    const known = (value: string | string[] | undefined) => (typeof value === "string" && gatewayCompany(value) ? value : null);
    const first = known(params.a) ?? POPULAR_MATCHUPS[0]![0];
    const second = known(params.b);
    return (
        <GatewayMatchupBoard initial={[first, second && second !== first ? second : POPULAR_MATCHUPS.find(([a]) => a === first)?.[1] ?? (first === "razorpay" ? "cashfree" : "razorpay")]} />
    );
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
  const requested = typeof params.providers === "string" ? params.providers.split(",") : [];
  const selected = [...new Set(requested)].filter(slug => providers.some(provider => provider.value === slug));
  const homeCountry = session?.organization?.entityCountry ?? "";
  const paramFrom = typeof params.from === "string" ? params.from.toUpperCase() : "";
  const paramTo = typeof params.to === "string" ? params.to.toUpperCase() : "";
  const hasParamRoute = countries.some(c => c.value === paramFrom) && countries.some(c => c.value === paramTo);

  return (
    <div className="flex flex-col gap-5">
      <ProviderWorkspace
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
